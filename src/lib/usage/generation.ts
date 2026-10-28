import "server-only";
import { z } from "zod";
import type { AIFeature } from "@/config/ai";
import { ERROR_SPECS, fromDatabaseError, GenerationError, type GenerationErrorCode } from "@/lib/ai/errors";
import { getTextProvider } from "@/lib/ai/provider";
import type { StructuredResult, TextProvider } from "@/lib/ai/types";
import { asService, pgErrorMessage } from "@/lib/db";
import type { AssetType, Json } from "@/lib/db/types";

const reservationSchema = z.object({
  job_id: z.uuid(),
  status: z.enum(["running", "succeeded", "failed"]),
  units: z.number(),
  replayed: z.boolean(),
  output_asset_id: z.uuid().nullable(),
  error_code: z.string().nullable(),
});

export type AssetDraft = {
  assetType: AssetType;
  title: string;
  content: Json;
  searchText: string;
  metadata?: Record<string, Json>;
  projectId?: string | null;
  brandId?: string | null;
  campaignId?: string | null;
};

type RunOptions<T, Ctx> = {
  /** Always derived from the verified session. */
  userId: string;
  feature: AIFeature;
  idempotencyKey: string;
  /** Non-sensitive metadata only (ids, enums, lengths) — never the raw prompt. */
  inputMetadata?: Record<string, Json>;
  /** Runs after credits are reserved and before the provider call (e.g. create the campaign row). */
  prepare?: () => Promise<Ctx>;
  generate: (provider: TextProvider, ctx: Ctx) => Promise<StructuredResult<T>>;
  toAsset: (data: T, ctx: Ctx) => AssetDraft;
};

export type GenerationOutcome<T, Ctx = undefined> =
  | { kind: "created"; assetId: string; data: T; units: number; model: string; jobId: string; context: Ctx }
  | { kind: "replayed"; assetId: string; content: Json; campaignId: string | null; units: number; jobId: string };

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

export function parseIdempotencyKey(header: string | null): string {
  return header && IDEMPOTENCY_KEY.test(header) ? header : crypto.randomUUID();
}

/**
 * Reserve → generate → persist, with a refund on any failure the user isn't responsible for.
 * Each step is its own short transaction; none is held open across the provider call.
 * The accounting functions are SECURITY DEFINER and only reachable from this trusted path.
 */
export async function runGeneration<T, Ctx = undefined>(options: RunOptions<T, Ctx>): Promise<GenerationOutcome<T, Ctx>> {
  // Fail fast — before charging — when the server can't possibly succeed.
  const provider = getTextProvider();

  let raw: unknown;
  try {
    raw = await asService(async (tx) => {
      const r = await tx.query<{ r: unknown }>("select public.reserve_generation($1, $2, $3, $4, $5, $6::jsonb) as r", [
        options.userId,
        options.feature,
        options.idempotencyKey,
        provider.id,
        provider.model,
        JSON.stringify(options.inputMetadata ?? {}),
      ]);
      return r.rows[0]?.r;
    });
  } catch (error) {
    const code = fromDatabaseError(pgErrorMessage(error));
    if (code === "internal") console.error("[usage] reserve failed", pgErrorMessage(error));
    throw new GenerationError(code);
  }
  const reservation = reservationSchema.parse(raw);
  if (reservation.replayed) return replay(options.userId, reservation);

  const jobId = reservation.job_id;
  try {
    const ctx = (options.prepare ? await options.prepare() : undefined) as Ctx;
    const result = await options.generate(provider, ctx);
    const draft = options.toAsset(result.data, ctx);

    const assetId = await asService(async (tx) => {
      const r = await tx.query<{ id: string }>(
        "select public.complete_generation($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7, $8, $9) as id",
        [
          jobId,
          draft.assetType,
          draft.title,
          JSON.stringify(draft.content),
          draft.searchText,
          JSON.stringify({ ...draft.metadata, attempts: result.attempts, usage: result.usage }),
          draft.projectId ?? null,
          draft.brandId ?? null,
          draft.campaignId ?? null,
        ],
      );
      return r.rows[0]?.id;
    });
    if (!assetId) throw new GenerationError("internal");
    return { kind: "created", assetId, data: result.data, units: reservation.units, model: result.model, jobId, context: ctx };
  } catch (error) {
    const generationError = error instanceof GenerationError ? error : new GenerationError("internal", { cause: error });
    if (!(error instanceof GenerationError)) console.error("[usage] generation crashed", error);
    try {
      await asService((tx) => tx.query("select public.fail_generation($1, $2, $3)", [jobId, generationError.code, generationError.refundable]));
    } catch (failError) {
      // If even the refund fails, the stale-job sweeper refunds it within 10 minutes.
      console.error("[usage] fail_generation failed", pgErrorMessage(failError));
    }
    throw generationError;
  }
}

async function replay<T, Ctx>(userId: string, reservation: z.infer<typeof reservationSchema>): Promise<GenerationOutcome<T, Ctx>> {
  if (reservation.status === "running") throw new GenerationError("already_in_progress");
  if (reservation.status === "failed" || !reservation.output_asset_id) {
    const code = reservation.error_code as GenerationErrorCode | null;
    throw new GenerationError(code && code in ERROR_SPECS ? code : "internal");
  }
  const asset = await asService(async (tx) => {
    const r = await tx.query<{ id: string; content: Json; campaign_id: string | null }>(
      "select id, content, campaign_id from public.generated_assets where id = $1 and user_id = $2",
      [reservation.output_asset_id, userId],
    );
    return r.rows[0] ?? null;
  });
  if (!asset) throw new GenerationError("not_found");
  return { kind: "replayed", assetId: asset.id, content: asset.content, campaignId: asset.campaign_id, units: reservation.units, jobId: reservation.job_id };
}

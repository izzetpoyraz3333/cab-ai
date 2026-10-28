import "server-only";
import { z } from "zod";
import type { AIFeature } from "@/config/ai";
import { fromDatabaseError, GenerationError, type GenerationErrorCode, ERROR_SPECS } from "@/lib/ai/errors";
import { getTextProvider } from "@/lib/ai/provider";
import type { StructuredResult, TextProvider } from "@/lib/ai/types";
import { createAdminClient, ServiceRoleNotConfiguredError } from "@/lib/supabase/admin";
import type { AssetType, Json } from "@/lib/supabase/database.types";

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
 * The database transaction is never held open across the provider call.
 */
export async function runGeneration<T, Ctx = undefined>(options: RunOptions<T, Ctx>): Promise<GenerationOutcome<T, Ctx>> {
  // Fail fast — before charging — when the server can't possibly succeed.
  const provider = getTextProvider();
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    if (error instanceof ServiceRoleNotConfiguredError) throw new GenerationError("accounting_unavailable");
    throw error;
  }

  const { data: raw, error: reserveError } = await admin.rpc("reserve_generation", {
    p_user_id: options.userId,
    p_feature: options.feature,
    p_idempotency_key: options.idempotencyKey,
    p_provider: provider.id,
    p_model: provider.model,
    p_input_metadata: options.inputMetadata ?? {},
  });
  if (reserveError) {
    const code = fromDatabaseError(reserveError.message);
    if (code === "internal") console.error("[usage] reserve failed", reserveError.code);
    throw new GenerationError(code);
  }
  const reservation = reservationSchema.parse(raw);

  if (reservation.replayed) return replay(admin, options.userId, reservation);

  const jobId = reservation.job_id;
  try {
    const ctx = (options.prepare ? await options.prepare() : undefined) as Ctx;
    const result = await options.generate(provider, ctx);
    const draft = options.toAsset(result.data, ctx);

    const { data: assetId, error: completeError } = await admin.rpc("complete_generation", {
      p_job_id: jobId,
      p_asset_type: draft.assetType,
      p_title: draft.title,
      p_content: draft.content,
      p_search_text: draft.searchText,
      p_metadata: { ...draft.metadata, attempts: result.attempts, usage: result.usage },
      p_project_id: draft.projectId ?? null,
      p_brand_id: draft.brandId ?? null,
      p_campaign_id: draft.campaignId ?? null,
    });
    if (completeError || !assetId) {
      console.error("[usage] complete failed", completeError?.code, completeError?.message);
      throw new GenerationError("internal");
    }
    return { kind: "created", assetId, data: result.data, units: reservation.units, model: result.model, jobId, context: ctx };
  } catch (error) {
    const generationError = error instanceof GenerationError ? error : new GenerationError("internal", { cause: error });
    if (!(error instanceof GenerationError)) console.error("[usage] generation crashed", error);
    const { error: failError } = await admin.rpc("fail_generation", {
      p_job_id: jobId,
      p_error_code: generationError.code,
      p_refund: generationError.refundable,
    });
    // If even the refund fails, the stale-job sweeper refunds it within 10 minutes.
    if (failError) console.error("[usage] fail_generation failed", failError.code);
    throw generationError;
  }
}

async function replay<T, Ctx>(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  reservation: z.infer<typeof reservationSchema>,
): Promise<GenerationOutcome<T, Ctx>> {
  if (reservation.status === "running") throw new GenerationError("already_in_progress");
  if (reservation.status === "failed" || !reservation.output_asset_id) {
    const code = reservation.error_code as GenerationErrorCode | null;
    throw new GenerationError(code && code in ERROR_SPECS ? code : "internal");
  }
  const { data, error } = await admin
    .from("generated_assets")
    .select("id, content, campaign_id")
    .eq("id", reservation.output_asset_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) throw new GenerationError("not_found");
  return {
    kind: "replayed",
    assetId: data.id,
    content: data.content,
    campaignId: data.campaign_id,
    units: reservation.units,
    jobId: reservation.job_id,
  };
}

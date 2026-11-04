import { z } from "zod";
import { GenerationError } from "@/lib/ai/errors";
import { buildCampaignPrompt, campaignToText } from "@/lib/ai/prompts/campaign";
import { BRAND_CONTEXT_COLUMNS, type BrandContext } from "@/lib/ai/prompts/shared";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, one } from "@/lib/db";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { campaignInputSchema, campaignOutputSchema, normalizeCampaignOutput } from "@/lib/validation/campaign";

const bodySchema = campaignInputSchema.extend({
  /** Regenerate into an existing campaign instead of creating a new one. */
  campaignId: z.uuid().optional(),
});

export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");
  // The service-role accounting path bypasses RLS, so enforce the MFA requirement here too.
  if (user.mfaPending) throw new GenerationError("mfa_required");

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) throw validationError(parsed.error);
  const { campaignId: existingCampaignId, ...input } = parsed.data;

  // Linked resources are loaded under RLS as the user: if it isn't theirs, it isn't found.
  const ctx = contextOf(user);
  const { brand, project, campaign } = await asUser(ctx, async (tx) => ({
    brand: input.brandId ? await one<BrandContext>(tx, `select ${BRAND_CONTEXT_COLUMNS} from public.brands where id = $1`, [input.brandId]) : null,
    project: input.projectId ? await one(tx, "select id from public.projects where id = $1", [input.projectId]) : null,
    campaign: existingCampaignId ? await one(tx, "select id from public.campaigns where id = $1", [existingCampaignId]) : null,
  }));
  if ((input.brandId && !brand) || (input.projectId && !project) || (existingCampaignId && !campaign)) {
    throw new GenerationError("not_found");
  }

  const outcome = await runGeneration({
    userId: user.id,
    feature: "campaign",
    idempotencyKey: parseIdempotencyKey(request.headers.get("idempotency-key")),
    inputMetadata: {
      objective: input.objective,
      platform: input.platform,
      language: input.language,
      tone: input.tone,
      brand_id: input.brandId ?? null,
      regenerate: Boolean(existingCampaignId),
    },
    prepare: async () => {
      if (existingCampaignId) {
        // Keep the stored brief in sync with what was regenerated.
        await asUser(ctx, (tx) =>
          tx.query("update public.campaigns set title = $1, objective = $2, platform = $3, input_data = $4::jsonb where id = $5", [
            input.name,
            input.objective,
            input.platform,
            JSON.stringify(input),
            existingCampaignId,
          ]),
        );
        return existingCampaignId;
      }
      const created = await asUser(ctx, (tx) =>
        one<{ id: string }>(
          tx,
          "insert into public.campaigns (title, objective, platform, brand_id, project_id, input_data) values ($1, $2, $3, $4, $5, $6::jsonb) returning id",
          [input.name, input.objective, input.platform, input.brandId ?? null, input.projectId ?? null, JSON.stringify(input)],
        ),
      );
      if (!created) throw new GenerationError("internal");
      return created.id;
    },
    generate: (provider) =>
      provider.generateStructured({
        ...buildCampaignPrompt(input, brand),
        schema: campaignOutputSchema,
        normalize: normalizeCampaignOutput,
        signal: request.signal,
      }),
    toAsset: (data, campaignId) => ({
      assetType: "campaign",
      title: `${input.name} — ${data.concept.name}`,
      content: data,
      searchText: campaignToText(data),
      metadata: { objective: input.objective, platform: input.platform, language: input.language },
      projectId: input.projectId ?? null,
      brandId: input.brandId ?? null,
      campaignId,
    }),
  });

  if (outcome.kind === "replayed") {
    return jsonOk({ assetId: outcome.assetId, campaignId: outcome.campaignId, content: outcome.content, units: outcome.units, replayed: true });
  }
  return jsonOk({
    assetId: outcome.assetId,
    campaignId: outcome.context,
    content: outcome.data,
    units: outcome.units,
    model: outcome.model,
    replayed: false,
  });
});

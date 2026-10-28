import { z } from "zod";
import { GenerationError } from "@/lib/ai/errors";
import { buildCampaignPrompt, campaignToText } from "@/lib/ai/prompts/campaign";
import { BRAND_CONTEXT_COLUMNS, type BrandContext } from "@/lib/ai/prompts/shared";
import { getSessionUser } from "@/lib/auth/session";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { campaignInputSchema, campaignOutputSchema } from "@/lib/validation/campaign";

const bodySchema = campaignInputSchema.extend({
  /** Regenerate into an existing campaign instead of creating a new one. */
  campaignId: z.uuid().optional(),
});

export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) throw validationError(parsed.error);
  const { campaignId: existingCampaignId, ...input } = parsed.data;

  // Every linked resource is loaded through the user's RLS client: if it isn't theirs, it isn't found.
  const supabase = await createClient();
  const [brand, project, campaign] = await Promise.all([
    input.brandId
      ? supabase.from("brands").select(BRAND_CONTEXT_COLUMNS).eq("id", input.brandId).maybeSingle<BrandContext>()
      : null,
    input.projectId ? supabase.from("projects").select("id").eq("id", input.projectId).maybeSingle() : null,
    existingCampaignId ? supabase.from("campaigns").select("id").eq("id", existingCampaignId).maybeSingle() : null,
  ]);
  if ((input.brandId && !brand?.data) || (input.projectId && !project?.data) || (existingCampaignId && !campaign?.data)) {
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
        await supabase
          .from("campaigns")
          .update({ title: input.name, objective: input.objective, platform: input.platform, input_data: input })
          .eq("id", existingCampaignId);
        return existingCampaignId;
      }
      const { data, error } = await supabase
        .from("campaigns")
        .insert({
          title: input.name,
          objective: input.objective,
          platform: input.platform,
          brand_id: input.brandId ?? null,
          project_id: input.projectId ?? null,
          input_data: input,
        })
        .select("id")
        .single();
      if (error || !data) throw new GenerationError("internal", { cause: error });
      return data.id;
    },
    generate: (provider) =>
      provider.generateStructured({
        ...buildCampaignPrompt(input, brand?.data ?? null),
        schema: campaignOutputSchema,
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

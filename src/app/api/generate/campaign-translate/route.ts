import { z } from "zod";
import { languages } from "@/config/options";
import { GenerationError } from "@/lib/ai/errors";
import { campaignToText } from "@/lib/ai/prompts/campaign";
import { buildCampaignTranslatePrompt } from "@/lib/ai/prompts/campaign-translate";
import { BRAND_CONTEXT_COLUMNS, type BrandContext } from "@/lib/ai/prompts/shared";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, one } from "@/lib/db";
import type { Json } from "@/lib/db/types";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { campaignOutputSchema, normalizeCampaignOutput } from "@/lib/validation/campaign";

const inputSchema = z.object({ assetId: z.uuid(), language: z.enum(languages) });

/** Localise one of your saved campaigns into another language; the result is a new library item. */
export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");
  if (user.mfaPending) throw new GenerationError("mfa_required");
  const parsed = inputSchema.safeParse(await readJson(request));
  if (!parsed.success) throw validationError(parsed.error);
  const { assetId, language } = parsed.data;

  const source = await asUser(contextOf(user), async (tx) => {
    const asset = await one<{ title: string; content: Json; brand_id: string | null; project_id: string | null }>(
      tx,
      "select title, content, brand_id, project_id from public.generated_assets where id = $1 and user_id = $2 and asset_type = 'campaign'",
      [assetId, user.id],
    );
    if (!asset) return null;
    const brand = asset.brand_id ? await one<BrandContext>(tx, `select ${BRAND_CONTEXT_COLUMNS} from public.brands where id = $1`, [asset.brand_id]) : null;
    return { asset, brand };
  });
  if (!source) throw new GenerationError("not_found");
  const campaign = campaignOutputSchema.safeParse(source.asset.content);
  if (!campaign.success) throw new GenerationError("invalid_input");

  const outcome = await runGeneration({
    userId: user.id,
    feature: "campaign_translate",
    idempotencyKey: parseIdempotencyKey(request.headers.get("idempotency-key")),
    inputMetadata: { source_asset_id: assetId, language },
    generate: (provider) =>
      provider.generateStructured({
        ...buildCampaignTranslatePrompt(campaign.data, language, source.brand),
        schema: campaignOutputSchema,
        normalize: normalizeCampaignOutput,
        temperature: 0.5,
        signal: request.signal,
      }),
    toAsset: (data) => ({
      assetType: "campaign",
      title: `${source.asset.title.replace(/\s+\([^)]*\)$/, "").slice(0, 140)} (${language})`,
      content: data,
      searchText: campaignToText(data),
      metadata: { language, localized_from: assetId },
      projectId: source.asset.project_id,
      brandId: source.asset.brand_id,
    }),
  });
  return jsonOk({ assetId: outcome.assetId, units: outcome.units, replayed: outcome.kind === "replayed" });
});

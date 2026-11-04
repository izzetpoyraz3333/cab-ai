import { GenerationError } from "@/lib/ai/errors";
import { buildBrandCheckPrompt } from "@/lib/ai/prompts/brand-check";
import { BRAND_CONTEXT_COLUMNS, type BrandContext } from "@/lib/ai/prompts/shared";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, one } from "@/lib/db";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { brandCheckInputSchema, brandCheckOutputSchema, findPhrases, type BrandCheckResult } from "@/lib/validation/brand-check";

export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");
  if (user.mfaPending) throw new GenerationError("mfa_required");

  const parsed = brandCheckInputSchema.safeParse(await readJson(request, 24_000));
  if (!parsed.success) throw validationError(parsed.error);
  const input = parsed.data;

  const brand = await asUser(contextOf(user), (tx) =>
    one<BrandContext>(tx, `select ${BRAND_CONTEXT_COLUMNS} from public.brands where id = $1 and user_id = $2`, [input.brandId, user.id]),
  );
  if (!brand) throw new GenerationError("not_found");
  // Deterministic checks, independent of the model.
  const forbiddenFound = findPhrases(input.text, brand.forbidden_phrases ?? []);
  const preferredUsed = findPhrases(input.text, brand.preferred_phrases ?? []);

  const outcome = await runGeneration({
    userId: user.id,
    feature: "brand_check",
    idempotencyKey: parseIdempotencyKey(request.headers.get("idempotency-key")),
    inputMetadata: { brand_id: input.brandId, length: input.text.length, forbidden_found: forbiddenFound.length },
    generate: (provider) =>
      provider.generateStructured({ ...buildBrandCheckPrompt(input, brand), schema: brandCheckOutputSchema, temperature: 0.3, signal: request.signal }),
    toAsset: (data) => {
      // A banned phrase caps the score, whatever the model thought.
      const score = forbiddenFound.length ? Math.min(data.score, 60) : data.score;
      const content: BrandCheckResult = { ...data, score, brandName: brand.name, original: input.text, forbiddenFound, preferredUsed };
      return {
        assetType: "brand_check",
        title: `${brand.name} — ${score}/100`,
        content,
        searchText: [brand.name, data.verdict, input.text].join("\n"),
        metadata: { score, forbidden: forbiddenFound.length },
        brandId: input.brandId,
      };
    },
  });

  if (outcome.kind === "replayed") return jsonOk({ assetId: outcome.assetId, content: outcome.content, units: outcome.units, replayed: true });
  const score = forbiddenFound.length ? Math.min(outcome.data.score, 60) : outcome.data.score;
  const content: BrandCheckResult = { ...outcome.data, score, brandName: brand.name, original: input.text, forbiddenFound, preferredUsed };
  return jsonOk({ assetId: outcome.assetId, content, units: outcome.units, replayed: false });
});

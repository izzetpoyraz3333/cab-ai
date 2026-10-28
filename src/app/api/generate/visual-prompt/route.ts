import { GenerationError } from "@/lib/ai/errors";
import { buildVisualPrompt } from "@/lib/ai/prompts/visual";
import { BRAND_CONTEXT_COLUMNS, type BrandContext } from "@/lib/ai/prompts/shared";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, one } from "@/lib/db";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { visualInputSchema, visualOutputSchema } from "@/lib/validation/visual";

export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");
  // The service-role accounting path bypasses RLS, so enforce the MFA requirement here too.
  if (user.mfaPending) throw new GenerationError("mfa_required");

  const parsed = visualInputSchema.safeParse(await readJson(request));
  if (!parsed.success) throw validationError(parsed.error);
  const input = parsed.data;

  const { brand, project } = await asUser(contextOf(user), async (tx) => ({
    brand: input.brandId ? await one<BrandContext>(tx, `select ${BRAND_CONTEXT_COLUMNS} from public.brands where id = $1`, [input.brandId]) : null,
    project: input.projectId ? await one(tx, "select id from public.projects where id = $1", [input.projectId]) : null,
  }));
  if ((input.brandId && !brand) || (input.projectId && !project)) throw new GenerationError("not_found");

  const outcome = await runGeneration({
    userId: user.id,
    feature: "visual_prompt",
    idempotencyKey: parseIdempotencyKey(request.headers.get("idempotency-key")),
    inputMetadata: {
      style: input.style,
      aspect_ratio: input.aspectRatio,
      platform: input.platform ?? null,
      brand_id: input.brandId ?? null,
    },
    generate: (provider) =>
      provider.generateStructured({
        ...buildVisualPrompt(input, brand),
        schema: visualOutputSchema,
        temperature: 0.9,
        signal: request.signal,
      }),
    toAsset: (data) => ({
      assetType: "visual_prompt",
      title: data.title,
      content: { ...data, brief: { description: input.description, style: input.style, aspectRatio: input.aspectRatio } },
      searchText: [data.title, data.prompt, data.shortPrompt, input.description].join("\n"),
      metadata: { style: input.style, aspectRatio: input.aspectRatio },
      projectId: input.projectId ?? null,
      brandId: input.brandId ?? null,
    }),
  });

  const content = outcome.kind === "replayed" ? outcome.content : outcome.data;
  return jsonOk({ assetId: outcome.assetId, content, units: outcome.units, replayed: outcome.kind === "replayed" });
});

import { GenerationError } from "@/lib/ai/errors";
import { buildCampaignPrompt } from "@/lib/ai/prompts/campaign";
import { getTextProvider } from "@/lib/ai/provider";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/security/request";
import { verifyCaptcha } from "@/lib/security/turnstile";
import { campaignOutputSchema, normalizeCampaignOutput } from "@/lib/validation/campaign";
import { demoInputSchema } from "@/lib/validation/demo";

/*
 * Public "try it" demo on the home page. No account and no credits, so it is fenced in:
 * same-origin only (handleRoute), CAPTCHA when configured, 3 runs per IP per day, and one
 * shared daily budget for all visitors so the demo can never eat the provider quota.
 * Nothing is stored.
 */

export const POST = handleRoute(async (request) => {
  const parsed = demoInputSchema.safeParse(await readJson(request, 4_000));
  if (!parsed.success) throw validationError(parsed.error);
  const { captchaToken, ...brief } = parsed.data;

  const ip = await clientIp();
  if (!(await verifyCaptcha(captchaToken ?? null, ip))) throw new GenerationError("unauthorized");
  // Per-visitor first, so one visitor can't spend the shared budget.
  if (!(await hitRateLimit("demoPerIp", ip))) throw new GenerationError("rate_limited");
  if (!(await hitRateLimit("demoGlobal", "all"))) throw new GenerationError("quota_exceeded");

  const provider = getTextProvider();
  const result = await provider.generateStructured({
    ...buildCampaignPrompt(
      {
        name: "Demo",
        objective: "awareness",
        platform: brief.platform,
        audience: brief.audience,
        product: brief.product,
        message: brief.product,
        language: brief.language,
        tone: "Friendly",
        variations: 2,
        brandId: undefined,
        projectId: undefined,
        industry: undefined,
        keywords: undefined,
        callToAction: undefined,
        constraints: undefined,
      },
      null,
    ),
    schema: campaignOutputSchema,
    normalize: normalizeCampaignOutput,
    signal: request.signal,
  });
  return jsonOk({ content: result.data });
});

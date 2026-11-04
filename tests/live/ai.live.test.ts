import { describe, expect, it, vi } from "vitest";

/*
 * LIVE tests against the real Gemini API with the key in .env.local — they cost quota and
 * depend on Google's availability, so they are not part of `npm test`.
 * Run with: npm run test:live
 *
 * They use the app's real prompts, schemas and provider (including the model fallback chain).
 */

// The assistant's data tools read the database; the live AI tests only need empty results.
vi.mock("@/lib/db", () => ({
  asUser: (_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ query: async () => ({ rows: [], rowCount: 0 }) }),
  many: async () => [],
}));

const { getTextProvider } = await import("@/lib/ai/provider");
const { buildCampaignPrompt } = await import("@/lib/ai/prompts/campaign");
const { buildVisualPrompt } = await import("@/lib/ai/prompts/visual");
const { runAssistant } = await import("@/lib/ai/assistant");
const { campaignInputSchema, campaignOutputSchema } = await import("@/lib/validation/campaign");
const { visualInputSchema, visualOutputSchema } = await import("@/lib/validation/visual");

const hasKey = Boolean(process.env.GEMINI_API_KEY);
const ctx = { userId: "00000000-0000-4000-8000-000000000001", aal: "aal1" as const };

const brand = {
  name: "Kuzey Kahve",
  description: "Specialty coffee roaster from Istanbul.",
  industry: "Food & beverage",
  target_audience: "Young professionals who work remotely",
  tone_of_voice: "Warm and witty",
  brand_personality: "Curious, honest",
  preferred_language: "Turkish",
  brand_colors: ["#3B2A20", "#F2E6D8"],
  typography: "Serif headlines",
  preferred_phrases: ["taze kavrulmuş"],
  forbidden_phrases: ["en ucuz", "garanti"],
  products: ["Filter coffee subscription"],
};

describe.skipIf(!hasKey)("live Gemini", () => {
  it("campaign: Turkish campaign with brand context matches the schema and respects forbidden phrases", async () => {
    const input = campaignInputSchema.parse({
      name: "Sonbahar Lansmanı",
      objective: "awareness",
      platform: "instagram",
      audience: "Evden çalışan genç profesyoneller",
      product: "Aylık filtre kahve aboneliği",
      message: "Her ay taze kavrulmuş kahve kapında",
      language: "Turkish",
      tone: "Friendly",
      variations: 3,
    });
    const result = await getTextProvider().generateStructured({ ...buildCampaignPrompt(input, brand as never), schema: campaignOutputSchema });
    expect(campaignOutputSchema.safeParse(result.data).success).toBe(true);
    expect(result.data.headlines).toHaveLength(3);
    const text = JSON.stringify(result.data).toLocaleLowerCase("tr");
    for (const banned of brand.forbidden_phrases) expect(text).not.toContain(banned);
    console.info("campaign served by", result.model, "attempts", result.attempts);
  });

  it("campaign: English, no brand, 5 variations", async () => {
    const input = campaignInputSchema.parse({
      name: "Spring bike sale",
      objective: "sales",
      platform: "facebook",
      audience: "Students who cycle to campus",
      product: "Lightweight city bikes",
      message: "Save 20% before the semester starts",
      variations: 5,
    });
    const result = await getTextProvider().generateStructured({ ...buildCampaignPrompt(input, null), schema: campaignOutputSchema });
    expect(result.data.headlines).toHaveLength(5);
  });

  it("visual prompt: produces a full art-directed prompt", async () => {
    const input = visualInputSchema.parse({
      description: "A cup of coffee on a wooden desk next to a laptop, morning light",
      style: "Photorealistic",
      aspectRatio: "4:5",
    });
    const result = await getTextProvider().generateStructured({ ...buildVisualPrompt(input, brand as never), schema: visualOutputSchema, temperature: 0.9 });
    expect(visualOutputSchema.safeParse(result.data).success).toBe(true);
    expect(result.data.prompt.length).toBeGreaterThan(80);
  });

  it.each([
    ["Turkish", "Instagram için bir kampanya taslağı hazırlar mısın? Ürün: el yapımı mum.", "draft_campaign"],
    ["English", "Which tool should I use to make image prompts?", null],
    ["Turkish", "Projelerimi listeler misin?", "list_projects"],
  ])("assistant (%s): routes and answers — %s", async (language, question, expectedTool) => {
    const { data: reply } = await runAssistant(getTextProvider(), question, { ctx, replyLanguage: language });
    expect(reply.reply.trim().length).toBeGreaterThan(10);
    if (expectedTool) expect(reply.tool).toBe(expectedTool);
    if (expectedTool === "draft_campaign") expect(reply.links[0]?.href).toMatch(/^\/dashboard\/create\?/);
  });
});

describe.skipIf(!hasKey)("live Gemini — 3D Lab", () => {
  it("composes a valid, renderable scene from a brief", async () => {
    const { buildScenePrompt } = await import("@/lib/ai/prompts/scene3d");
    const { normalizeSceneOutput, sceneInputSchema, sceneOutputSchema } = await import("@/lib/validation/scene3d");
    const input = sceneInputSchema.parse({ description: "A cosy coffee corner: a ceramic mug on a round wooden table next to a small plant", style: "Clay" });
    const result = await getTextProvider().generateStructured({
      ...buildScenePrompt(input, null),
      schema: sceneOutputSchema,
      normalize: normalizeSceneOutput,
      providerBounds: false,
      temperature: 0.7,
      maxOutputTokens: 12_000,
    });
    expect(result.data.objects.length).toBeGreaterThanOrEqual(3);
    expect(result.data.lights.length).toBeGreaterThanOrEqual(1);
    expect(result.data.meshPrompt.length).toBeGreaterThan(20);
    console.info("scene served by", result.model, "objects", result.data.objects.length);
  });
});

describe.skipIf(!hasKey)("live Gemini — brand tools", () => {
  it("brand check reviews copy and returns a rewrite", async () => {
    const { buildBrandCheckPrompt } = await import("@/lib/ai/prompts/brand-check");
    const { brandCheckInputSchema, brandCheckOutputSchema, findPhrases } = await import("@/lib/validation/brand-check");
    const input = brandCheckInputSchema.parse({
      brandId: "11111111-1111-4111-8111-111111111111",
      text: "En ucuz kahve burada! Hemen al, garanti memnuniyet. Kaçırma!!!",
      channel: "Instagram",
    });
    expect(findPhrases(input.text, brand.forbidden_phrases)).toEqual(["en ucuz", "garanti"]);
    const r = await getTextProvider().generateStructured({ ...buildBrandCheckPrompt(input, brand as never), schema: brandCheckOutputSchema, temperature: 0.3 });
    expect(r.data.score).toBeLessThan(80);
    expect(r.data.issues.length).toBeGreaterThan(0);
    expect(r.data.rewrite.toLocaleLowerCase("tr")).not.toContain("en ucuz");
  });

  it("localises a campaign keeping its structure", async () => {
    const { buildCampaignPrompt } = await import("@/lib/ai/prompts/campaign");
    const { buildCampaignTranslatePrompt } = await import("@/lib/ai/prompts/campaign-translate");
    const { campaignInputSchema, campaignOutputSchema, normalizeCampaignOutput } = await import("@/lib/validation/campaign");
    const input = campaignInputSchema.parse({ name: "Spring bikes", objective: "sales", platform: "instagram", audience: "Students", product: "City bikes", message: "Ride for less", variations: 3 });
    const source = await getTextProvider().generateStructured({ ...buildCampaignPrompt(input, null), schema: campaignOutputSchema, normalize: normalizeCampaignOutput });
    const out = await getTextProvider().generateStructured({
      ...buildCampaignTranslatePrompt(source.data, "Turkish", null),
      schema: campaignOutputSchema,
      normalize: normalizeCampaignOutput,
      temperature: 0.5,
    });
    expect(out.data.headlines).toHaveLength(source.data.headlines.length);
    // Turkish output: at least one Turkish-specific letter somewhere.
    expect(JSON.stringify(out.data)).toMatch(/[çğışöüİ]/);
  });
});

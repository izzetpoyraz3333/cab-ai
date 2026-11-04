import { z } from "zod";
import { campaignObjectives, languages, platforms, tones } from "@/config/options";

const objectiveValues = campaignObjectives.map((o) => o.value) as [string, ...string[]];
const platformValues = platforms.map((p) => p.value) as [string, ...string[]];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `v.max:${max}`)
    .optional()
    .transform((v) => (v ? v : undefined));

const optionalId = z
  .union([z.uuid(), z.literal("")])
  .optional()
  .transform((v) => (v ? v : undefined));

/** Campaign Studio brief. Shared by the client form and the API route. */
export const campaignInputSchema = z.object({
  name: z.string().trim().min(2, "v.campaignName").max(120, "v.max:120"),
  brandId: optionalId,
  projectId: optionalId,
  objective: z.enum(objectiveValues, { error: "v.objective" }),
  platform: z.enum(platformValues, { error: "v.platform" }),
  audience: z.string().trim().min(3, "v.audience").max(600, "v.max:600"),
  industry: optionalText(80),
  product: z.string().trim().min(2, "v.product").max(600, "v.max:600"),
  message: z.string().trim().min(3, "v.message").max(600, "v.max:600"),
  language: z.enum(languages).default("English"),
  tone: z.enum(tones).default("Professional"),
  keywords: optionalText(300),
  callToAction: optionalText(120),
  constraints: optionalText(600),
  variations: z.coerce.number().int().min(2).max(5).default(3),
});

export type CampaignInput = z.infer<typeof campaignInputSchema>;
/** Form state before transforms (all strings). */
export type CampaignFormValues = z.input<typeof campaignInputSchema>;

/** Structured output requested from the model. Bounds keep a runaway response from bloating the DB. */
export const campaignOutputSchema = z.object({
  summary: z.string().min(1).max(800),
  concept: z.object({
    name: z.string().min(1).max(120),
    description: z.string().min(1).max(1200),
  }),
  headlines: z.array(z.string().min(1).max(200)).min(2).max(8),
  primaryTexts: z.array(z.string().min(1).max(1500)).min(2).max(6),
  callsToAction: z.array(z.string().min(1).max(80)).min(1).max(6),
  audienceMessaging: z
    .array(z.object({ segment: z.string().min(1).max(120), message: z.string().min(1).max(600) }))
    .min(1)
    .max(5),
  platformAdaptations: z
    .array(z.object({ platform: z.string().min(1).max(60), copy: z.string().min(1).max(1500), notes: z.string().max(400) }))
    .min(1)
    .max(4),
  creativeDirection: z.object({
    visualStyle: z.string().min(1).max(600),
    imageIdeas: z.array(z.string().min(1).max(400)).min(1).max(5),
    colorNotes: z.string().max(300),
  }),
  hashtags: z.array(z.string().min(1).max(60)).max(15),
});

export type CampaignOutput = z.infer<typeof campaignOutputSchema>;

/**
 * Models sometimes return hashtags as one string ("#a #b #c") or without the "#".
 * Split and normalise them before validation.
 */
export function normalizeCampaignOutput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || !("hashtags" in raw) || !Array.isArray(raw.hashtags)) return raw;
  const tags = raw.hashtags
    .flatMap((h: unknown) => (typeof h === "string" ? h.split(/[\s,]+/) : []))
    .map((h: string) => h.replace(/^#*/, "").replace(/[^\p{L}\p{N}_]/gu, ""))
    .filter((h: string) => h.length > 0)
    .map((h: string) => `#${h}`);
  return { ...raw, hashtags: [...new Set(tags)] };
}

import { z } from "zod";
import { aspectRatios, imageStyles, lightingOptions, platforms } from "@/config/options";

const ratioValues = aspectRatios.map((r) => r.value) as [string, ...string[]];
const platformValues = platforms.map((p) => p.value) as [string, ...string[]];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const visualInputSchema = z.object({
  description: z.string().trim().min(8, "Describe the image in a sentence or two.").max(1200),
  style: z.enum(imageStyles),
  aspectRatio: z.enum(ratioValues),
  platform: z.enum(platformValues).optional().or(z.literal("").transform(() => undefined)),
  composition: optionalText(300),
  lighting: z.enum(lightingOptions).optional().or(z.literal("").transform(() => undefined)),
  mood: optionalText(200),
  negative: optionalText(400),
  brandId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  projectId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export type VisualInput = z.infer<typeof visualInputSchema>;
export type VisualFormValues = z.input<typeof visualInputSchema>;

export const visualOutputSchema = z.object({
  title: z.string().min(1).max(120),
  prompt: z.string().min(20).max(2500),
  negativePrompt: z.string().max(800),
  shortPrompt: z.string().min(5).max(400),
  parameters: z.object({
    aspectRatio: z.string().max(10),
    style: z.string().max(80),
    lighting: z.string().max(120),
    camera: z.string().max(200),
  }),
  variations: z.array(z.string().min(10).max(1200)).min(1).max(3),
  tips: z.array(z.string().min(1).max(300)).max(4),
});

export type VisualOutput = z.infer<typeof visualOutputSchema>;

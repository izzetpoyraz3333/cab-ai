import { z } from "zod";
import { languages, projectTypes, promptCategories } from "@/config/options";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v ? v : null))
    .nullable()
    .optional();

/** Comma- or newline-separated list → trimmed, de-duplicated array. */
const list = (maxItems: number, maxLength: number) =>
  z
    .string()
    .max(4000)
    .optional()
    .transform((v) =>
      [...new Set((v ?? "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean))].slice(0, maxItems).map((s) => s.slice(0, maxLength)),
    );

const hexColor = /^#(?:[0-9a-f]{3}){1,2}$/i;

export const brandSchema = z.object({
  name: z.string().trim().min(1, "Give the brand a name.").max(80),
  description: optionalText(2000),
  industry: optionalText(80),
  targetAudience: optionalText(1000),
  toneOfVoice: optionalText(200),
  brandPersonality: optionalText(500),
  preferredLanguage: z.enum(languages).default("English"),
  brandColors: z
    .string()
    .max(200)
    .optional()
    .transform((v) => [...new Set((v ?? "").split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))])
    .pipe(z.array(z.string().regex(hexColor, "Use hex colours like #8B5CF6.")).max(8, "Up to 8 colours.")),
  typography: optionalText(200),
  preferredPhrases: list(30, 120),
  forbiddenPhrases: list(30, 120),
  products: optionalText(2000),
  websiteUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(
      z
        .url({ protocol: /^https?$/, error: "Enter a full URL starting with https://" })
        .nullable(),
    ),
});

export type BrandInput = z.infer<typeof brandSchema>;

const projectTypeValues = projectTypes.map((p) => p.value) as [string, ...string[]];

export const projectSchema = z.object({
  title: z.string().trim().min(1, "Give the project a title.").max(120),
  description: optionalText(2000),
  projectType: z.enum(projectTypeValues).default("other"),
  brandId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => (v ? v : null)),
});

export type ProjectInput = z.infer<typeof projectSchema>;

const categoryValues = promptCategories.map((c) => c.value) as [string, ...string[]];

export const promptTemplateSchema = z.object({
  title: z.string().trim().min(1, "Give the template a title.").max(120),
  description: optionalText(500),
  category: z.enum(categoryValues),
  template: z.string().trim().min(10, "The template is too short.").max(4000),
  language: z.enum(languages).default("English"),
  tags: list(10, 30),
});

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a name.").max(80),
  locale: z.enum(["en", "tr"]).default("en"),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
  topic: z.enum(["general", "pro", "team", "support", "feedback"]).default("general"),
  message: z.string().trim().min(10, "Tell us a little more (at least 10 characters).").max(4000),
});

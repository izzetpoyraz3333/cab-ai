import { z } from "zod";

/** Brand voice check: does a piece of copy sound like the brand, and does it avoid its banned phrases? */

export const brandCheckInputSchema = z.object({
  brandId: z.uuid("v.brandRequired"),
  text: z.string().trim().min(20, "v.checkTextShort").max(4000, "v.max:4000"),
  channel: z
    .string()
    .trim()
    .max(60, "v.max:60")
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export type BrandCheckInput = z.infer<typeof brandCheckInputSchema>;
export type BrandCheckFormValues = z.input<typeof brandCheckInputSchema>;

export const brandCheckOutputSchema = z.object({
  score: z.number().int().min(0).max(100),
  verdict: z.string().min(1).max(300),
  toneMatch: z.string().min(1).max(500),
  strengths: z.array(z.string().min(1).max(240)).max(5),
  issues: z
    .array(z.object({ quote: z.string().min(1).max(240), problem: z.string().min(1).max(300), suggestion: z.string().min(1).max(300) }))
    .max(8),
  rewrite: z.string().min(1).max(6000),
});

export type BrandCheckOutput = z.infer<typeof brandCheckOutputSchema>;

/** What is stored and shown: the model's review plus the deterministic phrase scan. */
export const brandCheckResultSchema = brandCheckOutputSchema.extend({
  brandName: z.string().max(120),
  original: z.string().max(4000),
  forbiddenFound: z.array(z.string().max(200)).max(50),
  preferredUsed: z.array(z.string().max(200)).max(50),
});

export type BrandCheckResult = z.infer<typeof brandCheckResultSchema>;

/**
 * Case- and accent-insensitive whole-phrase search (Turkish dotted/dotless i handled).
 * Deterministic — this never depends on the model noticing.
 */
export function findPhrases(text: string, phrases: string[]): string[] {
  const norm = (s: string) => s.toLocaleLowerCase("tr").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/\s+/g, " ");
  const haystack = ` ${norm(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return [...new Set(phrases.map((p) => p.trim()).filter(Boolean))].filter((p) => {
    const needle = norm(p).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return needle.length > 0 && haystack.includes(` ${needle} `);
  });
}

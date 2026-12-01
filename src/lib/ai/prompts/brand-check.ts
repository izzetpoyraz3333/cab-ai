import type { BrandCheckInput } from "@/lib/validation/brand-check";
import { brandBlock, DATA_HANDLING_RULES, escapeForTag, line, type BrandContext } from "./shared";

export function buildBrandCheckPrompt(input: BrandCheckInput, brand: BrandContext) {
  const system = [
    "You are Cab Ai, a brand editor. Review the copy inside <brief> against the brand profile.",
    "score: 0–100 for how well it matches the brand's tone, audience and rules (100 = indistinguishable from the brand's best work).",
    "verdict: one sentence. toneMatch: two or three sentences on voice, audience fit and clarity.",
    "strengths: what already works. issues: up to 8 specific problems, each quoting the exact words from the copy, explaining the problem and suggesting a fix.",
    "Any phrase the brand must never use is always an issue. Do not invent rules the profile doesn't state.",
    "rewrite: the full copy rewritten in the brand's voice, same language as the original, same length ±20%, keeping every factual claim and adding none.",
    "Write the review (verdict, toneMatch, strengths, issues) in the same language as the copy.",
    DATA_HANDLING_RULES,
  ].join("\n");
  const brief = [line("Channel", input.channel), `Copy:\n${escapeForTag(input.text)}`].filter(Boolean).join("\n");
  return { system, prompt: `${brandBlock(brand)}\n\n<brief>\n${brief}\n</brief>` };
}

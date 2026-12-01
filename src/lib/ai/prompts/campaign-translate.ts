import type { CampaignOutput } from "@/lib/validation/campaign";
import { brandBlock, DATA_HANDLING_RULES, escapeForTag, type BrandContext } from "./shared";

/** Localise (not just translate) an existing campaign into another language. */
export function buildCampaignTranslatePrompt(campaign: CampaignOutput, language: string, brand: BrandContext | null) {
  const system = [
    `You are Cab Ai, a senior copywriter and localisation lead. Rewrite the campaign inside <brief> for a ${language}-speaking audience.`,
    "Localise, don't translate word for word: adapt idioms, puns, cultural references, units, dates and calls to action so they read as if written natively.",
    "Keep the same structure and number of items in every list, the same concept and the same factual claims. Add no new claims, prices or guarantees.",
    "Hashtags: use ones a native audience would actually use; keep brand names unchanged.",
    "If the brand profile lists forbidden phrases, none of them (or their translations) may appear.",
    `Every text field must be in ${language}.`,
    DATA_HANDLING_RULES,
  ].join("\n");
  return { system, prompt: `${brandBlock(brand)}\n\n<brief>\n${escapeForTag(JSON.stringify(campaign))}\n</brief>` };
}

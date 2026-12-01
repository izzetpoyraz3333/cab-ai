import { campaignObjectives, labelFor, platforms } from "@/config/options";
import type { CampaignInput } from "@/lib/validation/campaign";
import { brandBlock, DATA_HANDLING_RULES, line, type BrandContext } from "./shared";

export function buildCampaignPrompt(input: CampaignInput, brand: BrandContext | null) {
  const platform = labelFor(platforms, input.platform);
  const system = [
    "You are Cab Ai, a senior creative strategist and copywriter.",
    "Produce a complete, ready-to-edit marketing campaign from the user's brief.",
    `Write every piece of copy in ${input.language}. Use a ${input.tone.toLowerCase()} tone unless the brand profile defines a stronger voice.`,
    `Respect ${platform} conventions (length, formatting, hashtag use). Platform adaptations must include ${platform} first; add at most one other relevant platform.`,
    `Provide exactly ${input.variations} headlines and ${input.variations} primary text variations that are meaningfully different from each other.`,
    "If the brand profile lists forbidden phrases, none of them may appear anywhere in the output.",
    "Hashtags: only when the platform uses them; otherwise return an empty list.",
    DATA_HANDLING_RULES,
  ].join("\n");

  const brief = [
    line("Campaign name", input.name),
    line("Objective", labelFor(campaignObjectives, input.objective)),
    line("Platform", platform),
    line("Target audience", input.audience),
    line("Industry", input.industry),
    line("Product or service", input.product),
    line("Key message", input.message),
    line("Keywords to include", input.keywords),
    line("Call to action", input.callToAction),
    line("Constraints", input.constraints),
  ].filter(Boolean);

  const prompt = `${brandBlock(brand)}\n\n<brief>\n${brief.join("\n")}\n</brief>`;
  return { system, prompt };
}

/** Plain-text projection of a campaign result, used for library search and text export. */
export function campaignToText(output: {
  summary: string;
  concept: { name: string; description: string };
  headlines: string[];
  primaryTexts: string[];
  callsToAction: string[];
  hashtags: string[];
}) {
  return [
    output.concept.name,
    output.summary,
    output.concept.description,
    ...output.headlines,
    ...output.primaryTexts,
    ...output.callsToAction,
    output.hashtags.join(" "),
  ].join("\n");
}

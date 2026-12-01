import { labelFor, platforms } from "@/config/options";
import type { VisualInput } from "@/lib/validation/visual";
import { brandBlock, DATA_HANDLING_RULES, line, type BrandContext } from "./shared";

export function buildVisualPrompt(input: VisualInput, brand: BrandContext | null) {
  const system = [
    "You are Cab Ai, an art director who writes prompts for text-to-image models.",
    "Turn the user's idea into one production-ready image prompt plus alternatives.",
    "The main prompt must be a single paragraph in English, ordered: subject, setting, composition, lighting, style, camera/lens, colour, mood, quality cues.",
    "The short prompt is a compressed version under 60 words for tools with tight limits.",
    "Negative prompt: a comma-separated list of things to avoid, including the user's exclusions.",
    "Variations: different creative takes on the same idea, each a complete prompt.",
    "Tips: practical advice for getting this image right in common generators. Do not claim an image was generated.",
    "If a brand profile is given, reflect its colours and personality in the visual direction. Never render logos or text unless the user asks.",
    DATA_HANDLING_RULES,
  ].join("\n");

  const brief = [
    line("Image idea", input.description),
    line("Style", input.style),
    line("Aspect ratio", input.aspectRatio),
    line("Intended platform", input.platform ? labelFor(platforms, input.platform) : undefined),
    line("Composition", input.composition),
    line("Lighting", input.lighting),
    line("Mood", input.mood),
    line("Avoid", input.negative),
  ].filter(Boolean);

  return { system, prompt: `${brandBlock(brand)}\n\n<brief>\n${brief.join("\n")}\n</brief>` };
}

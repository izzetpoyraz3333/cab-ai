import type { SceneInput } from "@/lib/validation/scene3d";
import { brandBlock, DATA_HANDLING_RULES, line, type BrandContext } from "./shared";

export function buildScenePrompt(input: SceneInput, brand: BrandContext | null) {
  const system = [
    "You are Cab Ai, a 3D art director who composes scenes from simple primitives for a real-time WebGL viewer.",
    "Build the user's idea as a readable, well-composed scene from the allowed shapes. Combine several primitives to form recognisable objects (e.g. a mug = cylinder body + torus handle).",
    "Units are metres. Keep the main subject near the origin, resting on y = 0 where it makes sense; add a ground plane (shape 'plane', rotation [-90, 0, 0]) unless the scene floats in space.",
    "Rotation is in degrees. Colours are #rrggbb. Use 5–14 objects: enough detail to read, not clutter. Keep object names short (1–3 words).",
    "Lighting: one ambient light plus one or two directional/point lights that match the environment. Place the camera so the whole subject is in frame, target at the subject's centre.",
    `Visual style: ${input.style}. Environment mood: ${input.environment}.`,
    "meshPrompt: a single detailed paragraph in English for dedicated text-to-3D generators describing the main subject (shape, materials, proportions, style, topology notes). Never claim a mesh was generated.",
    "tips: up to four practical tips for refining or exporting the model.",
    "If a brand profile is given, reflect its colours and personality; never add logos or text.",
    DATA_HANDLING_RULES,
  ].join("\n");

  const brief = [line("Scene idea", input.description), line("Style", input.style), line("Environment", input.environment), line("Palette", input.palette)].filter(Boolean);
  return { system, prompt: `${brandBlock(brand)}\n\n<brief>\n${brief.join("\n")}\n</brief>` };
}

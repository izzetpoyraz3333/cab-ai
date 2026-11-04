import { z } from "zod";

/*
 * 3D Lab. The model returns a scene description built from primitives that the browser
 * renders with three.js (and exports to glTF). Every number is bounded so a model answer
 * can't produce a scene that hangs the viewer.
 */

export const SCENE_SHAPES = ["box", "sphere", "cylinder", "cone", "torus", "torusKnot", "plane", "capsule", "dodecahedron", "icosahedron"] as const;
export const SCENE_STYLES = ["Realistic", "Low-poly", "Toon", "Clay", "Neon", "Minimal"] as const;
export const SCENE_ENVIRONMENTS = ["studio", "sunset", "night", "forest", "city", "space"] as const;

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

export const sceneInputSchema = z.object({
  description: z.string().trim().min(10, "v.sceneDescription").max(1200, "v.max:1200"),
  style: z.enum(SCENE_STYLES).default("Realistic"),
  environment: z.enum(SCENE_ENVIRONMENTS).default("studio"),
  palette: optionalText(200),
  brandId: optionalId,
  projectId: optionalId,
});

export type SceneInput = z.infer<typeof sceneInputSchema>;
export type SceneFormValues = z.input<typeof sceneInputSchema>;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const coord = z.number().min(-50).max(50);
const vec3 = z.tuple([coord, coord, coord]);
const scale = z.tuple([z.number().min(0.01).max(30), z.number().min(0.01).max(30), z.number().min(0.01).max(30)]);
const unit = z.number().min(0).max(1);

export const sceneObjectSchema = z.object({
  name: z.string().min(1).max(60),
  shape: z.enum(SCENE_SHAPES),
  position: vec3,
  /** Degrees. */
  rotation: z.tuple([z.number().min(-360).max(360), z.number().min(-360).max(360), z.number().min(-360).max(360)]),
  scale,
  color: hex,
  metalness: unit,
  roughness: unit,
  emissive: hex,
  emissiveIntensity: z.number().min(0).max(5),
  opacity: z.number().min(0.05).max(1),
});

export const sceneOutputSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(600),
  background: hex,
  environment: z.enum(SCENE_ENVIRONMENTS),
  camera: z.object({ position: vec3, target: vec3, fov: z.number().min(20).max(90) }),
  lights: z
    .array(
      z.object({
        type: z.enum(["ambient", "directional", "point", "spot"]),
        color: hex,
        intensity: z.number().min(0).max(10),
        position: vec3,
      }),
    )
    .min(1)
    .max(6),
  objects: z.array(sceneObjectSchema).min(1).max(40),
  /** Text prompt for dedicated text-to-3D mesh generators (Meshy, Tripo, …). */
  meshPrompt: z.string().min(10).max(1200),
  tips: z.array(z.string().min(1).max(300)).max(4),
});

export type SceneOutput = z.infer<typeof sceneOutputSchema>;
export type SceneObject = z.infer<typeof sceneObjectSchema>;

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const toHex = (v: unknown, fallback: string) => {
  if (typeof v !== "string") return fallback;
  const s = v.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  const short = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(s);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : fallback;
};
const toVec = (v: unknown, min: number, max: number, fallback: number): [number, number, number] => {
  const a = Array.isArray(v) ? v : [];
  return [clamp(a[0], min, max, fallback), clamp(a[1], min, max, fallback), clamp(a[2], min, max, fallback)];
};

/**
 * Bring a model answer into range before validation: clamp numbers, expand #abc colours,
 * fill missing material fields with neutral defaults. Structure (shapes, arrays) still has
 * to be right — this only repairs harmless drift.
 */
export function normalizeSceneOutput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const objects = Array.isArray(r.objects)
    ? r.objects.map((o) => {
        if (!o || typeof o !== "object") return o;
        const x = o as Record<string, unknown>;
        return {
          ...x,
          position: toVec(x.position, -50, 50, 0),
          rotation: toVec(x.rotation, -360, 360, 0),
          scale: toVec(x.scale, 0.01, 30, 1),
          color: toHex(x.color, "#9ca3af"),
          emissive: toHex(x.emissive, "#000000"),
          metalness: clamp(x.metalness, 0, 1, 0.1),
          roughness: clamp(x.roughness, 0, 1, 0.6),
          emissiveIntensity: clamp(x.emissiveIntensity, 0, 5, 0),
          opacity: clamp(x.opacity, 0.05, 1, 1),
        };
      })
    : r.objects;
  const lights = Array.isArray(r.lights)
    ? r.lights.map((l) => {
        if (!l || typeof l !== "object") return l;
        const x = l as Record<string, unknown>;
        return { ...x, color: toHex(x.color, "#ffffff"), intensity: clamp(x.intensity, 0, 10, 1), position: toVec(x.position, -50, 50, 5) };
      })
    : r.lights;
  const camera =
    r.camera && typeof r.camera === "object"
      ? (() => {
          const c = r.camera as Record<string, unknown>;
          return { position: toVec(c.position, -50, 50, 6), target: toVec(c.target, -50, 50, 0), fov: clamp(c.fov, 20, 90, 45) };
        })()
      : r.camera;
  return { ...r, background: toHex(r.background, "#0b0b12"), objects, lights, camera };
}

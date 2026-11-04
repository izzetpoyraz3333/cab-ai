import type { SceneOutput } from "@/lib/validation/scene3d";

/**
 * Hand-made 3D Lab scene for the home page (no AI call): a product on a podium with floating
 * accents. Uses the same schema as generated scenes; a unit test keeps it valid.
 */
export const showcaseScene: SceneOutput = {
  title: "Launch podium",
  description: "A glossy product capsule on a two-step podium, with floating rings and orbs in the brand colours.",
  background: "#0b0b14",
  environment: "night",
  camera: { position: [5.5, 3.6, 6.5], target: [0, 1.2, 0], fov: 42 },
  lights: [
    { type: "ambient", color: "#ffffff", intensity: 0.35, position: [0, 0, 0] },
    { type: "directional", color: "#ffffff", intensity: 2.2, position: [5, 9, 6] },
    { type: "point", color: "#8b5cf6", intensity: 3, position: [-3, 3, 2] },
    { type: "spot", color: "#0ea5e9", intensity: 2.5, position: [3, 6, -3] },
  ],
  objects: [
    { name: "Floor", shape: "plane", position: [0, 0, 0], rotation: [-90, 0, 0], scale: [30, 30, 1], color: "#11111c", metalness: 0.1, roughness: 0.9, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Podium base", shape: "cylinder", position: [0, 0.2, 0], rotation: [0, 0, 0], scale: [3.4, 0.4, 3.4], color: "#1f1f2e", metalness: 0.4, roughness: 0.35, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Podium top", shape: "cylinder", position: [0, 0.6, 0], rotation: [0, 0, 0], scale: [2.4, 0.4, 2.4], color: "#2a2a3d", metalness: 0.5, roughness: 0.3, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Glow ring", shape: "torus", position: [0, 0.82, 0], rotation: [90, 0, 0], scale: [3, 3, 0.4], color: "#8b5cf6", metalness: 0.2, roughness: 0.3, emissive: "#8b5cf6", emissiveIntensity: 1.6, opacity: 1 },
    { name: "Product", shape: "capsule", position: [0, 1.75, 0], rotation: [0, 0, 12], scale: [1.4, 1.4, 1.4], color: "#f5f3ff", metalness: 0.6, roughness: 0.15, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Product band", shape: "torus", position: [0, 1.8, 0], rotation: [90, 0, 12], scale: [1.15, 1.15, 0.6], color: "#0ea5e9", metalness: 0.8, roughness: 0.2, emissive: "#0ea5e9", emissiveIntensity: 0.6, opacity: 1 },
    { name: "Accent knot", shape: "torusKnot", position: [-2.4, 2.6, -0.8], rotation: [20, 40, 0], scale: [0.9, 0.9, 0.9], color: "#ec4899", metalness: 0.7, roughness: 0.2, emissive: "#ec4899", emissiveIntensity: 0.5, opacity: 1 },
    { name: "Orb large", shape: "sphere", position: [2.3, 2.9, -1.2], rotation: [0, 0, 0], scale: [0.8, 0.8, 0.8], color: "#0ea5e9", metalness: 0.3, roughness: 0.1, emissive: "#0ea5e9", emissiveIntensity: 0.9, opacity: 0.9 },
    { name: "Orb small", shape: "sphere", position: [1.6, 3.8, 1.1], rotation: [0, 0, 0], scale: [0.35, 0.35, 0.35], color: "#fbbf24", metalness: 0.2, roughness: 0.2, emissive: "#fbbf24", emissiveIntensity: 1.2, opacity: 1 },
    { name: "Gem", shape: "icosahedron", position: [-1.8, 1.25, 1.6], rotation: [15, 30, 10], scale: [0.55, 0.55, 0.55], color: "#a78bfa", metalness: 0.9, roughness: 0.05, emissive: "#4c1d95", emissiveIntensity: 0.4, opacity: 1 },
    { name: "Block", shape: "box", position: [2.1, 0.35, 1.7], rotation: [0, 25, 0], scale: [0.7, 0.7, 0.7], color: "#1e293b", metalness: 0.3, roughness: 0.5, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
  ],
  meshPrompt:
    "A glossy white product capsule with a glowing cyan band standing on a dark two-step circular podium with a violet neon ring, floating pink torus knot and glowing orbs, studio night lighting, high detail, PBR materials.",
  tips: [],
};

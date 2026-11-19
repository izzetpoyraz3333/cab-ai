// @ts-check
/** Accounts (and a few library items) created by seed.mjs for the E2E server. Test-only data. */

/** @param {string} title */
const visual = (title) => ({
  title,
  prompt: "A ceramic coffee cup on a sunlit wooden table, steam rising, shallow depth of field, warm morning light, photorealistic.",
  negativePrompt: "text, logos",
  shortPrompt: "Ceramic coffee cup, morning light",
  parameters: { aspectRatio: "4:5", style: "Photorealistic", lighting: "Golden hour", camera: "50mm, f/1.8" },
  variations: ["The same cup from directly above on a linen napkin, soft daylight."],
  tips: ["Keep the steam subtle."],
});

const scene = {
  title: "Seed coffee scene",
  description: "A mug on a round table beside a small plant.",
  background: "#14121c",
  environment: "studio",
  camera: { position: [3.5, 2.6, 4], target: [0, 0.6, 0], fov: 45 },
  lights: [
    { type: "ambient", color: "#ffffff", intensity: 0.5, position: [0, 0, 0] },
    { type: "directional", color: "#fff1dd", intensity: 2.2, position: [4, 7, 3] },
  ],
  objects: [
    { name: "Floor", shape: "plane", position: [0, 0, 0], rotation: [-90, 0, 0], scale: [8, 8, 1], color: "#2a2633", metalness: 0, roughness: 0.9, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Table top", shape: "cylinder", position: [0, 0.75, 0], rotation: [0, 0, 0], scale: [2, 0.08, 2], color: "#8b5a2b", metalness: 0, roughness: 0.6, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Table leg", shape: "cylinder", position: [0, 0.37, 0], rotation: [0, 0, 0], scale: [0.15, 0.75, 0.15], color: "#6b4423", metalness: 0, roughness: 0.6, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Mug", shape: "cylinder", position: [0.2, 0.95, 0], rotation: [0, 0, 0], scale: [0.3, 0.35, 0.3], color: "#f2efe9", metalness: 0.05, roughness: 0.3, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Mug handle", shape: "torus", position: [0.42, 0.95, 0], rotation: [0, 0, 90], scale: [0.25, 0.25, 0.25], color: "#f2efe9", metalness: 0.05, roughness: 0.3, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
    { name: "Plant", shape: "icosahedron", position: [-0.5, 1.05, 0.2], rotation: [0, 20, 0], scale: [0.45, 0.45, 0.45], color: "#6b8f5e", metalness: 0, roughness: 0.8, emissive: "#000000", emissiveIntensity: 0, opacity: 1 },
  ],
  meshPrompt: "A glossy white ceramic mug on a round walnut side table next to a small potted plant, cosy studio product shot.",
  tips: ["Bevel the table edge before exporting."],
};

/** A complete Campaign Studio result, so previews and presentation links are testable without AI. */
const campaign = {
  summary: "A launch campaign for Nova cold brew that frames the morning coffee as a small daily win.",
  concept: { name: "Small wins, cold brewed", description: "Every can is a tiny victory before nine: no queue, no sugar, all taste." },
  headlines: ["Your first win of the day comes in a can", "Cold brew, zero queue"],
  primaryTexts: [
    "Skip the café line. Nova cold brew is steeped for 18 hours, canned without sugar and ready when you are. Grab one, crack it open and start the day already one step ahead.",
    "Fresh taste, recyclable can, no added sugar. Nova cold brew is the shortcut your mornings deserve.",
  ],
  callsToAction: ["Try Nova today", "Find a store"],
  audienceMessaging: [{ segment: "Remote workers", message: "Café-quality coffee without leaving your desk." }],
  platformAdaptations: [
    { platform: "Instagram", copy: "Small wins, cold brewed. ☕ Steeped 18 hours, zero sugar, ready when you are.", notes: "Use a bright product shot." },
    { platform: "X", copy: "Your first win of the day comes in a can. Nova cold brew: 18 hours steeped, zero sugar.", notes: "" },
  ],
  creativeDirection: { visualStyle: "Bright, sunny flat-lays with the can as the hero.", imageIdeas: ["A can on a desk at sunrise"], colorNotes: "Warm orange and deep green." },
  hashtags: ["#coldbrew", "#morningwin"],
};

export const SEED_ASSETS = {
  communityVisual: "Seed morning coffee prompt",
  moderationVisual: "Seed moderation sample",
  scene: scene.title,
  campaign: "Seed launch campaign",
  challengeEntry: "Seed retro poster prompt",
  pinVisual: "Seed pinned showcase prompt",
  versionedCampaign: "Seed versioned campaign",
  brand: "Seed Nova Coffee",
};

/** Two generated versions of one campaign, for the compare view. */
export const SEED_CAMPAIGN_VERSIONS = [
  { ...campaign, headlines: ["Your first win of the day comes in a can", "Cold brew, zero queue"] },
  { ...campaign, headlines: ["Your first small win of the day comes in a can", "Cold brew, zero waiting"] },
];

export const E2E_USERS = {
  a: {
    email: "alice@e2e.example.com",
    password: "Alice-e2e-pass-1",
    name: "Alice Tester",
    plan: "pro",
    admin: false,
    assets: [
      { type: "visual_prompt", title: SEED_ASSETS.communityVisual, content: visual(SEED_ASSETS.communityVisual) },
      { type: "visual_prompt", title: SEED_ASSETS.moderationVisual, content: visual(SEED_ASSETS.moderationVisual) },
      { type: "scene_3d", title: SEED_ASSETS.scene, content: scene },
      { type: "campaign", title: SEED_ASSETS.campaign, content: campaign },
      { type: "visual_prompt", title: SEED_ASSETS.pinVisual, content: visual(SEED_ASSETS.pinVisual) },
    ],
  },
  b: {
    email: "bob@e2e.example.com",
    password: "Bob-e2e-pass-1",
    name: "Bob Tester",
    plan: "free",
    admin: false,
    assets: [{ type: "visual_prompt", title: SEED_ASSETS.challengeEntry, content: visual(SEED_ASSETS.challengeEntry) }],
  },
  admin: { email: "admin@e2e.example.com", password: "Admin-e2e-pass-1", name: "Ada Admin", plan: "pro", admin: true },
  // Used only by the 2FA spec, which turns 2FA on and signs in with codes.
  mfa: { email: "mfa@e2e.example.com", password: "Mfa-e2e-pass-1", name: "Mia Factor", plan: "free", admin: false },
  // Used only by the password spec (changing a password ends the account's other sessions).
  // Used only by the privacy spec, which deletes this account.
  del: { email: "dana@e2e.example.com", password: "Dana-e2e-pass-1", name: "Dana Delete", plan: "free", admin: false },
  pw: { email: "pat@e2e.example.com", password: "Pat-e2e-pass-1", name: "Pat Password", plan: "free", admin: false },
};

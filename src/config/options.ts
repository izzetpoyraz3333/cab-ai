/** Option lists shared by forms, validation schemas and prompt builders. */

export const campaignObjectives = [
  { value: "awareness", label: "Brand awareness" },
  { value: "engagement", label: "Engagement" },
  { value: "traffic", label: "Traffic" },
  { value: "leads", label: "Lead generation" },
  { value: "sales", label: "Sales" },
  { value: "launch", label: "Product launch" },
  { value: "event", label: "Event promotion" },
] as const;

export const platforms = [
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "facebook", label: "Facebook" },
  { value: "x", label: "X (Twitter)" },
  { value: "youtube", label: "YouTube" },
  { value: "google_ads", label: "Google Ads" },
  { value: "email", label: "Email" },
  { value: "website", label: "Website / landing page" },
] as const;

export const tones = [
  "Professional",
  "Friendly",
  "Bold",
  "Playful",
  "Luxurious",
  "Inspirational",
  "Minimal",
  "Witty",
] as const;

export const languages = ["English", "Turkish", "German", "French", "Spanish", "Italian", "Portuguese", "Arabic"] as const;

export const imageStyles = [
  "Photorealistic",
  "Cinematic",
  "Editorial photography",
  "3D render",
  "Flat illustration",
  "Watercolor",
  "Line art",
  "Isometric",
  "Retro / vintage",
  "Minimalist",
] as const;

export const aspectRatios = [
  { value: "1:1", label: "1:1 — Square post" },
  { value: "4:5", label: "4:5 — Portrait feed" },
  { value: "9:16", label: "9:16 — Story / Reel" },
  { value: "16:9", label: "16:9 — Landscape / YouTube" },
  { value: "3:2", label: "3:2 — Classic photo" },
  { value: "21:9", label: "21:9 — Banner" },
] as const;

export const lightingOptions = ["Natural daylight", "Golden hour", "Studio softbox", "Neon", "Moody low-key", "High-key bright", "Backlit"] as const;

export const projectTypes = [
  { value: "campaign", label: "Campaign" },
  { value: "social", label: "Social content" },
  { value: "visual", label: "Visual direction" },
  { value: "brand", label: "Brand work" },
  { value: "other", label: "Other" },
] as const;

export const promptCategories = [
  { value: "social", label: "Social media" },
  { value: "advertising", label: "Advertising" },
  { value: "product", label: "Product descriptions" },
  { value: "email", label: "Email marketing" },
  { value: "brand", label: "Brand identity" },
  { value: "creative", label: "Creative direction" },
  { value: "image", label: "Image prompts" },
  { value: "seo", label: "SEO content" },
  { value: "3d", label: "3D" },
  { value: "video", label: "Video" },
] as const;

export function labelFor<T extends { value: string; label: string }>(list: readonly T[], value: string) {
  return list.find((item) => item.value === value)?.label ?? value;
}

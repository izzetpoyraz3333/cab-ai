/** Ready-made Campaign Studio briefs. Texts live in the dictionaries under `presets.items`. */
export const briefPresets = [
  { id: "blackFriday", objective: "sales", platform: "instagram", tone: "Bold" },
  { id: "launch", objective: "launch", platform: "linkedin", tone: "Inspirational" },
  { id: "ramadan", objective: "engagement", platform: "instagram", tone: "Friendly" },
  { id: "backToSchool", objective: "traffic", platform: "tiktok", tone: "Playful" },
  { id: "webinar", objective: "leads", platform: "linkedin", tone: "Professional" },
  { id: "appDownload", objective: "traffic", platform: "x", tone: "Witty" },
] as const;

export type BriefPresetId = (typeof briefPresets)[number]["id"];

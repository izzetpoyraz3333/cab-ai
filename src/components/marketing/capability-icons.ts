import { Bot, FolderKanban, Palette, ScrollText, Sparkles, Wand2, type LucideIcon } from "lucide-react";

export const capabilityIds = ["campaign", "visual", "brand", "prompts", "workspace", "assistant"] as const;
export type CapabilityId = (typeof capabilityIds)[number];

export const capabilityIcons: Record<CapabilityId, LucideIcon> = {
  campaign: Sparkles,
  visual: Wand2,
  brand: Palette,
  prompts: ScrollText,
  workspace: FolderKanban,
  assistant: Bot,
};

import { Bot, FileText, Megaphone, Wand2, type LucideIcon } from "lucide-react";
import type { AssetType } from "@/lib/supabase/database.types";

export const assetTypeMeta: Record<AssetType, { label: string; icon: LucideIcon }> = {
  campaign: { label: "Campaign", icon: Megaphone },
  visual_prompt: { label: "Image prompt", icon: Wand2 },
  assistant_note: { label: "Assistant note", icon: Bot },
  text: { label: "Text", icon: FileText },
};

export const featureLabels: Record<string, string> = {
  campaign: "Campaign Studio",
  visual_prompt: "Visual Lab",
  assistant: "Assistant",
};

export const jobErrorLabels: Record<string, string> = {
  ai_timeout: "Timed out",
  ai_rate_limited: "Provider busy",
  ai_model_unavailable: "Model unavailable",
  ai_invalid_output: "Invalid output",
  ai_empty_response: "Empty response",
  ai_content_blocked: "Blocked by safety policy",
  ai_network: "Network error",
  ai_invalid_credentials: "Provider credentials rejected",
  ai_not_configured: "AI not configured",
  expired: "Interrupted",
  internal: "Internal error",
};

import { AlertTriangle } from "lucide-react";
import { CampaignResult } from "@/components/campaigns/campaign-result";
import { VisualResult } from "@/components/visual-lab/visual-result";
import { Alert } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import type { AssetType, Json } from "@/lib/supabase/database.types";
import { campaignOutputSchema } from "@/lib/validation/campaign";
import { visualOutputSchema } from "@/lib/validation/visual";
import type { ProjectOption } from "./asset-toolbar";
import { assistantNoteSchema } from "@/lib/validation/assistant";
import { AssistantNote } from "./assistant-note";

type AssetViewerProps = {
  asset: {
    id: string;
    asset_type: AssetType;
    title: string;
    content: Json;
    is_favorite: boolean;
    project_id: string | null;
  };
  projects: ProjectOption[];
  afterDelete?: string;
};

/** Renders a stored asset with the right viewer. Content is re-validated, never trusted. */
export async function AssetViewer({ asset, projects, afterDelete }: AssetViewerProps) {
  const common = { assetId: asset.id, isFavorite: asset.is_favorite, projectId: asset.project_id, projects, afterDelete };

  if (asset.asset_type === "campaign") {
    const parsed = campaignOutputSchema.safeParse(asset.content);
    if (parsed.success) return <CampaignResult {...common} title={asset.title} content={parsed.data} />;
  }
  if (asset.asset_type === "visual_prompt") {
    const parsed = visualOutputSchema.safeParse(asset.content);
    if (parsed.success) return <VisualResult {...common} content={parsed.data} />;
  }
  if (asset.asset_type === "assistant_note") {
    const parsed = assistantNoteSchema.safeParse(asset.content);
    if (parsed.success) return <AssistantNote {...common} title={asset.title} content={parsed.data} />;
  }
  return (
    <Alert tone="warning">
      <AlertTriangle />
      <p>{(await getT()).t.library.unreadable}</p>
    </Alert>
  );
}

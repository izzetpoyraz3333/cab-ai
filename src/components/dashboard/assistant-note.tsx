"use client";

import { Card } from "@/components/ui/surfaces";
import { CopyButton } from "@/components/ui/copy-button";
import { useI18n } from "@/i18n/client";
import type { AssistantNoteContent } from "@/lib/validation/assistant";
import { AssetToolbar, type ProjectOption } from "./asset-toolbar";

type Props = {
  assetId: string;
  title: string;
  content: AssistantNoteContent;
  isFavorite: boolean;
  projectId: string | null;
  projects: ProjectOption[];
  afterDelete?: string;
};

export function AssistantNote({ assetId, title, content, isFavorite, projectId, projects, afterDelete }: Props) {
  const { t } = useI18n();
  const text = `Q: ${content.question}\n\n${content.reply}`;
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <AssetToolbar
        assetId={assetId}
        title={title}
        isFavorite={isFavorite}
        projectId={projectId}
        projects={projects}
        exportText={() => text}
        exportJson={() => content}
        afterDelete={afterDelete}
      />
      <Card className="p-5">
        <p className="text-xs font-medium tracking-wide text-subtle uppercase">{t.assistant.youAskedLabel}</p>
        <p className="mt-2 text-sm">{content.question}</p>
      </Card>
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium tracking-wide text-subtle uppercase">{t.assistant.title}</p>
          <CopyButton value={content.reply} label={t.assistant.copyReply} />
        </div>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{content.reply}</p>
      </Card>
    </div>
  );
}

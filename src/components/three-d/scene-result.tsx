"use client";

import { Box } from "lucide-react";
import { AssetToolbar, type ProjectOption } from "@/components/dashboard/asset-toolbar";
import { CopyButton } from "@/components/ui/copy-button";
import { Badge, Card } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import type { SceneOutput } from "@/lib/validation/scene3d";
import { SceneViewer } from "./scene-viewer";

type SceneResultProps = {
  assetId: string;
  content: SceneOutput;
  isFavorite: boolean;
  projectId: string | null;
  projects: ProjectOption[];
  afterDelete?: string;
};

export function SceneResult({ assetId, content, isFavorite, projectId, projects, afterDelete }: SceneResultProps) {
  return (
    <div className="space-y-5">
      <SceneHeader content={content} />
      <AssetToolbar
        shareable
        assetId={assetId}
        title={content.title}
        isFavorite={isFavorite}
        projectId={projectId}
        projects={projects}
        exportText={() => sceneAsText(content)}
        exportJson={() => content}
        afterDelete={afterDelete}
      />
      <SceneDetails content={content} />
    </div>
  );
}

export function SceneHeader({ content }: { content: SceneOutput }) {
  const { t } = useI18n();
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{content.title}</h2>
      <p className="mt-1 text-sm text-muted">{content.description}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge tone="neutral">{t.scene.environments[content.environment]}</Badge>
      </div>
    </div>
  );
}

/** Viewer + mesh prompt + tips + object list. Shared by the library and community views. */
export function SceneDetails({ content }: { content: SceneOutput }) {
  const { t } = useI18n();
  const s = t.scene;
  return (
    <>
      <SceneViewer scene={content} title={content.title} />
      <Card className="p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{s.meshPrompt}</h3>
          <CopyButton value={content.meshPrompt} label={s.meshPrompt} />
        </div>
        <p className="mt-2 text-sm leading-relaxed">{content.meshPrompt}</p>
      </Card>
      {content.tips.length > 0 && (
        <Card className="p-5">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{s.tips}</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
            {content.tips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </Card>
      )}
      <details className="rounded-xl border border-border bg-surface p-5">
        <summary className="cursor-pointer text-sm font-medium">{s.objectList}</summary>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {content.objects.map((o, i) => (
            <li key={i} className="flex items-center gap-2 rounded-lg bg-bg-subtle px-3 py-2">
              <span aria-hidden className="size-3 shrink-0 rounded-full border border-white/20" style={{ background: o.color }} />
              <span className="truncate">{o.name}</span>
              <span className="ml-auto font-mono text-xs text-subtle">{o.shape}</span>
            </li>
          ))}
        </ul>
      </details>
      <div className="flex items-start gap-3 rounded-lg border border-dashed border-border-strong p-4 text-sm text-muted">
        <Box className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
        <p>{s.notMesh}</p>
      </div>
    </>
  );
}

export function sceneAsText(c: SceneOutput) {
  return [
    c.title,
    "",
    c.description,
    "",
    "Mesh prompt:",
    c.meshPrompt,
    "",
    "Objects:",
    ...c.objects.map((o) => `- ${o.name} (${o.shape}) at ${o.position.join(", ")} colour ${o.color}`),
    ...(c.tips.length ? ["", "Tips:", ...c.tips.map((x) => `- ${x}`)] : []),
  ].join("\n");
}

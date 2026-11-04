"use client";

import { ImageOff } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { Badge, Card } from "@/components/ui/surfaces";
import { AssetToolbar, type ProjectOption } from "@/components/dashboard/asset-toolbar";
import { useI18n } from "@/i18n/client";
import type { VisualOutput } from "@/lib/validation/visual";

type VisualResultProps = {
  assetId: string;
  content: VisualOutput;
  isFavorite: boolean;
  projectId: string | null;
  projects: ProjectOption[];
  afterDelete?: string;
};

export function VisualResult({ assetId, content, isFavorite, projectId, projects, afterDelete }: VisualResultProps) {
  const { t, fmt } = useI18n();
  const r = t.visual.result;
  const p = content.parameters;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{content.title}</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[p.style, p.aspectRatio, p.lighting].filter(Boolean).map((v) => (
            <Badge key={v} tone="neutral">
              {v}
            </Badge>
          ))}
        </div>
      </div>
      <AssetToolbar
        shareable
        assetId={assetId}
        title={content.title}
        isFavorite={isFavorite}
        projectId={projectId}
        projects={projects}
        exportText={() => visualAsText(content)}
        exportJson={() => content}
        afterDelete={afterDelete}
      />

      <PromptBlock label={r.prompt} value={content.prompt} emphasis />
      <div className="grid gap-5 lg:grid-cols-2">
        <PromptBlock label={r.shortPrompt} value={content.shortPrompt} />
        <PromptBlock label={r.negative} value={content.negativePrompt || "—"} copyable={Boolean(content.negativePrompt)} />
      </div>
      {p.camera && (
        <Card className="p-5">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{r.camera}</h3>
          <p className="mt-2 text-sm">{p.camera}</p>
        </Card>
      )}
      <Card className="p-5">
        <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{r.alternatives}</h3>
        <ol className="mt-3 space-y-2">
          {content.variations.map((v, i) => (
            <li key={i} className="flex items-start gap-3 rounded-lg bg-bg-subtle p-3">
              <span className="mt-0.5 font-mono text-xs text-subtle">{i + 1}</span>
              <p className="flex-1 text-sm leading-relaxed">{v}</p>
              <CopyButton value={v} label={fmt(r.copyVariation, { n: i + 1 })} />
            </li>
          ))}
        </ol>
      </Card>
      {content.tips.length > 0 && (
        <Card className="p-5">
          <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{r.tips}</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
            {content.tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </Card>
      )}
      <div className="flex items-start gap-3 rounded-lg border border-dashed border-border-strong p-4 text-sm text-muted">
        <ImageOff className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
        <p>{r.notImage}</p>
      </div>
    </div>
  );
}

function PromptBlock({ label, value, emphasis = false, copyable = true }: { label: string; value: string; emphasis?: boolean; copyable?: boolean }) {
  const { t, fmt } = useI18n();
  return (
    <Card className={emphasis ? "border-accent/30 p-5" : "p-5"}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{label}</h3>
        {copyable && <CopyButton value={value} label={fmt(t.visual.result.copyLabel, { label })} size="sm" variant="secondary" />}
      </div>
      <p className={emphasis ? "mt-3 font-mono text-[13px] leading-relaxed" : "mt-3 text-sm leading-relaxed text-muted"}>{value}</p>
    </Card>
  );
}

export function visualAsText(c: VisualOutput) {
  return [
    c.title,
    "",
    "PROMPT",
    c.prompt,
    "",
    "SHORT PROMPT",
    c.shortPrompt,
    "",
    "NEGATIVE PROMPT",
    c.negativePrompt,
    "",
    `Style: ${c.parameters.style} · Aspect ratio: ${c.parameters.aspectRatio} · Lighting: ${c.parameters.lighting}`,
    c.parameters.camera ? `Camera: ${c.parameters.camera}` : "",
    "",
    "VARIATIONS",
    ...c.variations.map((v, i) => `${i + 1}. ${v}`),
  ].join("\n");
}

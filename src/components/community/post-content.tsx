import { AlertTriangle } from "lucide-react";
import { SceneDetails } from "@/components/three-d/scene-result";
import { CopyButton } from "@/components/ui/copy-button";
import { Alert, Badge, Card } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import type { Json, PostKind } from "@/lib/db/types";
import { campaignOutputSchema } from "@/lib/validation/campaign";
import { sceneOutputSchema } from "@/lib/validation/scene3d";
import { visualOutputSchema } from "@/lib/validation/visual";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="text-xs font-medium tracking-wide text-subtle uppercase">{title}</h2>
      <div className="mt-3">{children}</div>
    </Card>
  );
}

/** Read-only view of a published snapshot. Content is re-validated before rendering. */
export async function PostContent({ kind, content }: { kind: PostKind; content: Json }) {
  const { t } = await getT();

  if (kind === "scene_3d") {
    const parsed = sceneOutputSchema.safeParse(content);
    if (parsed.success) {
      return (
        <div className="space-y-5">
          <p className="text-sm text-muted">{parsed.data.description}</p>
          <SceneDetails content={parsed.data} />
        </div>
      );
    }
  }

  if (kind === "visual_prompt") {
    const parsed = visualOutputSchema.safeParse(content);
    if (parsed.success) {
      const v = parsed.data;
      const r = t.visual.result;
      return (
        <div className="space-y-5">
          <Section title={r.prompt}>
            <div className="flex items-start gap-2">
              <p className="flex-1 text-sm leading-relaxed">{v.prompt}</p>
              <CopyButton value={v.prompt} label={r.prompt} />
            </div>
          </Section>
          <div className="grid gap-5 lg:grid-cols-2">
            <Section title={r.shortPrompt}>
              <p className="text-sm">{v.shortPrompt}</p>
            </Section>
            <Section title={r.negative}>
              <p className="text-sm text-muted">{v.negativePrompt || "—"}</p>
            </Section>
          </div>
          <Section title={r.alternatives}>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {v.variations.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ol>
          </Section>
          <p className="text-xs text-subtle">{r.notImage}</p>
        </div>
      );
    }
  }

  if (kind === "campaign") {
    const parsed = campaignOutputSchema.safeParse(content);
    if (parsed.success) {
      const c = parsed.data;
      const r = t.campaignResult;
      return (
        <div className="space-y-5">
          <Section title={r.concept}>
            <p className="font-medium">{c.concept.name}</p>
            <p className="mt-1 text-sm text-muted">{c.concept.description}</p>
          </Section>
          <Section title={r.headlines}>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              {c.headlines.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </Section>
          <Section title={r.primaryText}>
            <div className="space-y-3 text-sm leading-relaxed whitespace-pre-line">
              {c.primaryTexts.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </Section>
          <Section title={r.ctas}>
            <div className="flex flex-wrap gap-1.5">
              {c.callsToAction.map((x, i) => (
                <Badge key={i} tone="accent">
                  {x}
                </Badge>
              ))}
            </div>
          </Section>
          {c.hashtags.length > 0 && <p className="text-sm text-accent-text">{c.hashtags.join(" ")}</p>}
        </div>
      );
    }
  }

  return (
    <Alert tone="warning">
      <AlertTriangle />
      <p>{t.library.unreadable}</p>
    </Alert>
  );
}

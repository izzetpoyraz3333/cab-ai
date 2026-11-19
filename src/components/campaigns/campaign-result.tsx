"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ImagePlus, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Textarea } from "@/components/ui/form-controls";
import { Badge, Card } from "@/components/ui/surfaces";
import { AssetToolbar, type ProjectOption } from "@/components/dashboard/asset-toolbar";
import { AdPreviews, type PreviewBrand } from "./ad-previews";
import { LocalizeCampaignButton } from "./localize-dialog";
import { ShareLinkButton } from "./share-link-dialog";
import { PollButton } from "@/components/polls/poll-dialog";
import { useI18n } from "@/i18n/client";
import { campaignToText } from "@/lib/ai/prompts/campaign";
import { updateAssetContent } from "@/lib/actions/workspace";
import type { CampaignOutput } from "@/lib/validation/campaign";

type CampaignResultProps = {
  assetId: string;
  title: string;
  content: CampaignOutput;
  isFavorite: boolean;
  projectId: string | null;
  projects: ProjectOption[];
  afterDelete?: string;
  /** Brand name and colours for the ad previews. */
  brand?: PreviewBrand | null;
};

export function CampaignResult({ assetId, title, content, isFavorite, projectId, projects, afterDelete, brand }: CampaignResultProps) {
  const { t, fmt } = useI18n();
  const r = t.campaignResult;
  const [saved, setSaved] = useState(content);
  const [draft, setDraft] = useState(content);
  const [assetTitle, setAssetTitle] = useState(title);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const data = editing ? draft : saved;

  function save() {
    const cleaned: CampaignOutput = {
      ...draft,
      headlines: draft.headlines.map((s) => s.trim()).filter(Boolean),
      primaryTexts: draft.primaryTexts.map((s) => s.trim()).filter(Boolean),
      callsToAction: draft.callsToAction.map((s) => s.trim()).filter(Boolean),
    };
    startTransition(async () => {
      const result = await updateAssetContent({
        id: assetId,
        title: assetTitle,
        content: cleaned,
        searchText: campaignToText(cleaned),
      });
      if (!result.ok) return void toast.error(result.error);
      setSaved(cleaned);
      setDraft(cleaned);
      setEditing(false);
      toast.success(r.saved);
    });
  }

  const editList = (key: "headlines" | "primaryTexts" | "callsToAction", i: number, value: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].map((v, j) => (j === i ? value : v)) }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          {editing ? (
            <Input aria-label={r.title} value={assetTitle} onChange={(e) => setAssetTitle(e.target.value)} maxLength={160} />
          ) : (
            <h2 className="text-xl font-semibold tracking-tight">{assetTitle}</h2>
          )}
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{data.summary}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {editing ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => (setDraft(saved), setAssetTitle(title), setEditing(false))} disabled={pending}>
                <X /> {r.cancel}
              </Button>
              <Button size="sm" onClick={save} loading={pending}>
                <Check /> {r.save}
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              <Pencil /> {r.edit}
            </Button>
          )}
        </div>
      </div>

      {!editing && (
        <AssetToolbar
        shareable
          assetId={assetId}
          title={assetTitle}
          isFavorite={isFavorite}
          projectId={projectId}
          projects={projects}
          exportText={() => campaignAsText(assetTitle, saved)}
          exportJson={() => ({ title: assetTitle, ...saved })}
          afterDelete={afterDelete}
        />
      )}
      {!editing && (
        <div className="-mt-2 flex flex-wrap gap-2">
          <LocalizeCampaignButton assetId={assetId} />
          <ShareLinkButton assetId={assetId} />
          <PollButton assetId={assetId} headlines={saved.headlines} />
          <Button asChild variant="secondary" size="sm">
            <Link href={`/dashboard/designer?asset=${assetId}`}>
              <ImagePlus /> {t.designer.open}
            </Link>
          </Button>
        </div>
      )}

      <Card className="relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-accent/15 blur-3xl" />
        <p className="text-xs font-medium tracking-wide text-accent-text uppercase">{r.concept}</p>
        <h3 className="mt-2 text-lg font-semibold">{data.concept.name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">{data.concept.description}</p>
      </Card>

      {!editing && <AdPreviews content={saved} brand={brand} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <ListSection title={r.headlines} items={data.headlines} editing={editing} onEdit={(i, v) => editList("headlines", i, v)} />
        <ListSection
          title={r.ctas}
          items={data.callsToAction}
          editing={editing}
          onEdit={(i, v) => editList("callsToAction", i, v)}
        />
      </div>

      <ListSection
        title={r.primaryText}
        items={data.primaryTexts}
        editing={editing}
        multiline
        onEdit={(i, v) => editList("primaryTexts", i, v)}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>{r.adaptations}</SectionTitle>
          <div className="mt-3 space-y-4">
            {data.platformAdaptations.map((p, i) => (
              <div key={`${p.platform}-${i}`} className="rounded-lg bg-bg-subtle p-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="info">{p.platform}</Badge>
                  <CopyButton value={p.copy} label={fmt(r.copyPlatform, { platform: p.platform })} />
                </div>
                <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{p.copy}</p>
                {p.notes && <p className="mt-2 text-xs text-subtle">{p.notes}</p>}
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle>{r.audienceMessaging}</SectionTitle>
          <dl className="mt-3 space-y-3">
            {data.audienceMessaging.map((a, i) => (
              <div key={`${a.segment}-${i}`}>
                <dt className="text-sm font-medium">{a.segment}</dt>
                <dd className="mt-0.5 text-sm text-muted">{a.message}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle>{r.creativeDirection}</SectionTitle>
        <p className="mt-3 text-sm leading-relaxed">{data.creativeDirection.visualStyle}</p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
          {data.creativeDirection.imageIdeas.map((idea, i) => (
            <li key={i}>{idea}</li>
          ))}
        </ul>
        {data.creativeDirection.colorNotes && <p className="mt-3 text-xs text-subtle">{data.creativeDirection.colorNotes}</p>}
        {data.hashtags.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {data.hashtags.map((h) => (
              <span key={h} className="rounded bg-secondary-soft px-2 py-0.5 text-xs text-secondary">
                {h.startsWith("#") ? h : `#${h}`}
              </span>
            ))}
            <CopyButton value={data.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")} label={r.copyHashtags} />
          </div>
        )}
      </Card>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{children}</h3>;
}

function ListSection({
  title,
  items,
  editing,
  multiline = false,
  onEdit,
}: {
  title: string;
  items: string[];
  editing: boolean;
  multiline?: boolean;
  onEdit: (index: number, value: string) => void;
}) {
  const { t, fmt } = useI18n();
  return (
    <Card className="p-5">
      <SectionTitle>{title}</SectionTitle>
      <ol className="mt-3 space-y-2">
        {items.map((item, i) => (
          <li key={i} className="group flex items-start gap-3 rounded-lg bg-bg-subtle p-3">
            <span className="mt-0.5 font-mono text-xs text-subtle">{i + 1}</span>
            {editing ? (
              multiline ? (
                <Textarea aria-label={`${title} ${i + 1}`} value={item} onChange={(e) => onEdit(i, e.target.value)} rows={4} />
              ) : (
                <Input aria-label={`${title} ${i + 1}`} value={item} onChange={(e) => onEdit(i, e.target.value)} />
              )
            ) : (
              <>
                <p className="flex-1 text-sm leading-relaxed whitespace-pre-line">{item}</p>
                <CopyButton value={item} label={fmt(t.campaignResult.copyItem, { section: title, n: i + 1 })} />
              </>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function campaignAsText(title: string, c: CampaignOutput) {
  const section = (name: string, lines: string[]) => `${name}\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  return [
    title,
    "",
    c.summary,
    "",
    `CONCEPT: ${c.concept.name}`,
    c.concept.description,
    "",
    section("HEADLINES", c.headlines),
    "",
    section("PRIMARY TEXT", c.primaryTexts),
    "",
    section("CALLS TO ACTION", c.callsToAction),
    "",
    "PLATFORM ADAPTATIONS",
    ...c.platformAdaptations.map((p) => `[${p.platform}]\n${p.copy}${p.notes ? `\n(${p.notes})` : ""}`),
    "",
    "AUDIENCE MESSAGING",
    ...c.audienceMessaging.map((a) => `- ${a.segment}: ${a.message}`),
    "",
    "CREATIVE DIRECTION",
    c.creativeDirection.visualStyle,
    ...c.creativeDirection.imageIdeas.map((i) => `- ${i}`),
    c.hashtags.length ? `\n${c.hashtags.join(" ")}` : "",
  ].join("\n");
}

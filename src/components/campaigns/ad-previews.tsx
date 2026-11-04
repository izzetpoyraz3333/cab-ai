"use client";

import { useMemo, useState } from "react";
import { Bookmark, Globe, Heart, MessageCircle, MoreHorizontal, Repeat2, Send, ThumbsUp } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { CampaignOutput } from "@/lib/validation/campaign";

/*
 * Ad previews: the campaign's copy placed in generic social-feed frames (feed post, story,
 * professional network, microblog) so a draft can be judged in context. The frames are
 * deliberately neutral — no platform logos or trade dress — and the creative is a typographic
 * placeholder built from the brand colours, not a generated image.
 */

export type PreviewBrand = { name: string; colors: string[] };

type Format = "feed" | "story" | "pro" | "micro";
const FORMATS: Format[] = ["feed", "story", "pro", "micro"];
/** Platform keywords used to pick a matching platform adaptation for each frame. */
const PLATFORM_HINTS: Record<Format, RegExp> = {
  feed: /insta|facebook|meta/i,
  story: /stor|reel|tiktok/i,
  pro: /linked/i,
  micro: /twitter|\bx\b|thread/i,
};
/** Visible caption length before "more" on a typical feed, and the microblog hard limit. */
const FEED_FOLD = 125;
const MICRO_LIMIT = 280;

const PALETTES = [
  ["#8b5cf6", "#0ea5e9"],
  ["#f97316", "#db2777"],
  ["#10b981", "#0f766e"],
  ["#111827", "#6b7280"],
];

const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;

export function AdPreviews({ content, brand }: { content: CampaignOutput; brand?: PreviewBrand | null }) {
  const { t, fmt } = useI18n();
  const p = t.adPreview;
  const brandColors = (brand?.colors ?? []).filter((c) => HEX.test(c));
  const palettes = brandColors.length >= 1 ? [[brandColors[0], brandColors[1] ?? brandColors[0]], ...PALETTES] : PALETTES;
  const [format, setFormat] = useState<Format>("feed");
  const [variant, setVariant] = useState(0);
  const [palette, setPalette] = useState(0);
  const name = brand?.name || content.concept.name;
  const variants = Math.max(1, Math.min(content.headlines.length, content.primaryTexts.length));
  const v = Math.min(variant, variants - 1);
  const [from, to] = palettes[Math.min(palette, palettes.length - 1)];

  const copy = useMemo(() => {
    const adaptation = content.platformAdaptations.find((a) => PLATFORM_HINTS[format].test(a.platform));
    return {
      headline: content.headlines[v] ?? content.headlines[0],
      text: adaptation?.copy ?? content.primaryTexts[v] ?? content.primaryTexts[0],
      cta: content.callsToAction[v % content.callsToAction.length] ?? content.callsToAction[0],
      tags: content.hashtags.slice(0, 5).join(" "),
      fromAdaptation: Boolean(adaptation),
    };
  }, [content, format, v]);

  const creative = { headline: copy.headline, concept: content.concept.name, from, to };

  return (
    <section aria-labelledby="ad-previews-title" className="rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="ad-previews-title" className="text-xs font-medium tracking-wide text-subtle uppercase">
            {p.title}
          </h3>
          <p className="mt-1 text-xs text-subtle">{p.disclaimer}</p>
        </div>
        <div role="tablist" aria-label={p.formats} className="flex flex-wrap gap-1 rounded-lg bg-bg-subtle p-1">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={format === f}
              onClick={() => setFormat(f)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                format === f ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
              )}
            >
              {p.format[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-muted">
        {variants > 1 && (
          <div className="flex items-center gap-1.5" role="group" aria-label={p.variant}>
            <span>{p.variant}</span>
            {Array.from({ length: variants }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={v === i}
                onClick={() => setVariant(i)}
                className={cn("size-7 rounded-md font-mono", v === i ? "bg-accent text-white" : "bg-bg-subtle hover:text-text")}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1.5" role="group" aria-label={p.palette}>
          <span>{p.palette}</span>
          {palettes.map(([a, b], i) => (
            <button
              key={`${a}-${b}-${i}`}
              type="button"
              aria-pressed={palette === i}
              aria-label={i === 0 && brandColors.length ? p.brandPalette : fmt(p.paletteN, { n: i + 1 })}
              onClick={() => setPalette(i)}
              className={cn("size-6 rounded-full ring-offset-2 ring-offset-surface", palette === i ? "ring-2 ring-text" : "ring-1 ring-border-strong")}
              style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
            />
          ))}
        </div>
        {copy.fromAdaptation && <span className="text-subtle">{p.usingAdaptation}</span>}
      </div>

      <div className="mt-5 flex justify-center rounded-xl bg-bg-subtle p-4 sm:p-8" role="tabpanel" aria-label={p.format[format]} data-testid="ad-preview">
        {format === "feed" && <FeedFrame name={name} copy={copy} creative={creative} />}
        {format === "story" && <StoryFrame name={name} copy={copy} creative={creative} />}
        {format === "pro" && <ProFrame name={name} copy={copy} creative={creative} />}
        {format === "micro" && <MicroFrame name={name} copy={copy} creative={creative} />}
      </div>
    </section>
  );
}

type Copy = { headline: string; text: string; cta: string; tags: string };
type CreativeProps = { headline: string; concept: string; from: string; to: string };
type FrameProps = { name: string; copy: Copy; creative: CreativeProps };

/** Typographic stand-in for the ad image: brand gradient, concept and headline. */
function Creative({ headline, concept, from, to, aspect, large = false }: CreativeProps & { aspect: string; large?: boolean }) {
  return (
    <div className={cn("relative flex w-full flex-col justify-end overflow-hidden p-5 text-white", aspect)} style={{ background: `linear-gradient(140deg, ${from}, ${to})` }}>
      <div className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-white/15 blur-2xl" />
      <div className="pointer-events-none absolute bottom-8 -left-8 size-28 rounded-full bg-black/15 blur-2xl" />
      <p className="relative text-[10px] font-medium tracking-[0.2em] uppercase opacity-80">{concept}</p>
      <p className={cn("relative mt-2 font-semibold tracking-tight text-balance", large ? "text-3xl leading-tight" : "text-xl leading-snug")}>{headline}</p>
    </div>
  );
}

function Avatar({ name, from, to, size = "size-9" }: { name: string; from: string; to: string; size?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full text-sm font-semibold text-white", size)} style={{ background: `linear-gradient(135deg, ${from}, ${to})` }} aria-hidden>
      {name.trim().charAt(0).toUpperCase() || "V"}
    </span>
  );
}

function handleOf(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 15) || "brand";
}

function FeedFrame({ name, copy, creative }: FrameProps) {
  const { t } = useI18n();
  const p = t.adPreview;
  const [open, setOpen] = useState(false);
  const caption = `${copy.text}${copy.tags ? `\n${copy.tags}` : ""}`;
  const folded = caption.length > FEED_FOLD && !open;
  return (
    <article className="w-full max-w-[380px] overflow-hidden rounded-xl bg-white text-[13px] text-neutral-900 shadow-2xl">
      <header className="flex items-center gap-2.5 px-3 py-2.5">
        <Avatar name={name} from={creative.from} to={creative.to} size="size-8" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-semibold">{handleOf(name)}</p>
          <p className="text-[11px] text-neutral-500">{p.sponsored}</p>
        </div>
        <MoreHorizontal className="size-4 text-neutral-500" aria-hidden />
      </header>
      <Creative {...creative} aspect="aspect-square" large />
      <div className="flex items-center justify-between bg-neutral-100 px-3 py-2.5 text-[13px] font-semibold">
        <span className="truncate">{copy.cta}</span>
        <span aria-hidden>›</span>
      </div>
      <div className="flex items-center gap-3.5 px-3 pt-2.5" aria-hidden>
        <Heart className="size-5" />
        <MessageCircle className="size-5" />
        <Send className="size-5" />
        <Bookmark className="ml-auto size-5" />
      </div>
      <p className="px-3 pt-2 pb-3 leading-snug whitespace-pre-line">
        <span className="font-semibold">{handleOf(name)}</span> {folded ? `${caption.slice(0, FEED_FOLD).trimEnd()}… ` : caption}
        {folded && (
          <button type="button" onClick={() => setOpen(true)} className="text-neutral-500">
            {p.more}
          </button>
        )}
      </p>
    </article>
  );
}

function StoryFrame({ name, copy, creative }: FrameProps) {
  const { t } = useI18n();
  return (
    <article className="relative aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-2xl text-white shadow-2xl" style={{ background: `linear-gradient(160deg, ${creative.from}, ${creative.to})` }}>
      <div className="absolute inset-x-3 top-3 flex gap-1" aria-hidden>
        <span className="h-0.5 flex-1 rounded bg-white" />
        <span className="h-0.5 flex-1 rounded bg-white/40" />
        <span className="h-0.5 flex-1 rounded bg-white/40" />
      </div>
      <header className="absolute inset-x-3 top-6 flex items-center gap-2 text-xs">
        <Avatar name={name} from="#ffffff33" to="#ffffff11" size="size-7" />
        <span className="font-semibold">{handleOf(name)}</span>
        <span className="opacity-75">{t.adPreview.sponsored}</span>
      </header>
      <div className="pointer-events-none absolute top-1/4 -right-12 size-48 rounded-full bg-white/15 blur-3xl" />
      <div className="absolute inset-x-5 top-1/2 -translate-y-1/2">
        <p className="text-[10px] font-medium tracking-[0.2em] uppercase opacity-80">{creative.concept}</p>
        <p className="mt-2 text-2xl leading-tight font-semibold tracking-tight text-balance">{copy.headline}</p>
        <p className="mt-3 line-clamp-4 text-xs leading-relaxed opacity-90">{copy.text}</p>
      </div>
      <div className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-1.5">
        <span aria-hidden className="text-lg leading-none">⌃</span>
        <span className="max-w-[85%] truncate rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-900">{copy.cta}</span>
      </div>
    </article>
  );
}

function ProFrame({ name, copy, creative }: FrameProps) {
  const { t } = useI18n();
  const p = t.adPreview;
  return (
    <article className="w-full max-w-[460px] overflow-hidden rounded-lg bg-white text-[13px] text-neutral-900 shadow-2xl">
      <header className="flex items-start gap-2.5 px-4 pt-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-md text-base font-semibold text-white" style={{ background: `linear-gradient(135deg, ${creative.from}, ${creative.to})` }} aria-hidden>
          {name.trim().charAt(0).toUpperCase() || "V"}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-[11px] text-neutral-500">{p.followers}</p>
          <p className="flex items-center gap-1 text-[11px] text-neutral-500">
            {p.promoted} · <Globe className="size-3" aria-hidden />
          </p>
        </div>
      </header>
      <p className="line-clamp-4 px-4 pt-2.5 pb-3 leading-relaxed whitespace-pre-line">{copy.text}</p>
      <Creative {...creative} aspect="aspect-[1.91/1]" />
      <div className="flex items-center gap-3 bg-neutral-100 px-4 py-3">
        <p className="min-w-0 flex-1 truncate font-semibold">{copy.headline}</p>
        <span className="shrink-0 rounded-full border border-blue-700 px-3.5 py-1 text-xs font-semibold text-blue-700">{copy.cta}</span>
      </div>
      <div className="flex justify-around border-t border-neutral-200 px-2 py-2 text-xs font-medium text-neutral-600" aria-hidden>
        <span className="flex items-center gap-1.5"><ThumbsUp className="size-4" /> {p.like}</span>
        <span className="flex items-center gap-1.5"><MessageCircle className="size-4" /> {p.comment}</span>
        <span className="flex items-center gap-1.5"><Repeat2 className="size-4" /> {p.repost}</span>
        <span className="flex items-center gap-1.5"><Send className="size-4" /> {p.send}</span>
      </div>
    </article>
  );
}

function MicroFrame({ name, copy, creative }: FrameProps) {
  const { t, fmt } = useI18n();
  const p = t.adPreview;
  const body = `${copy.text}${copy.tags ? ` ${copy.tags}` : ""}`;
  const over = body.length > MICRO_LIMIT;
  return (
    <div className="w-full max-w-[460px]">
      <article className="flex gap-3 rounded-2xl bg-black p-4 text-[14px] text-neutral-100 shadow-2xl ring-1 ring-white/10">
        <Avatar name={name} from={creative.from} to={creative.to} size="size-10" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-1.5 leading-tight">
            <span className="font-semibold">{name}</span>
            <span className="text-neutral-500">@{handleOf(name)}</span>
            <span className="ml-auto text-xs text-neutral-500">{p.ad}</span>
          </p>
          <p className="mt-1 leading-snug whitespace-pre-line">
            {over ? body.slice(0, MICRO_LIMIT) : body}
            {over && <mark className="bg-red-500/30 text-neutral-100">{body.slice(MICRO_LIMIT)}</mark>}
          </p>
          <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-white/15">
            <Creative {...creative} aspect="aspect-[16/9]" />
            <p className="truncate px-3 py-2 text-xs text-neutral-400">{copy.cta}</p>
          </div>
          <div className="mt-3 flex justify-between pr-6 text-neutral-500" aria-hidden>
            <MessageCircle className="size-4" />
            <Repeat2 className="size-4" />
            <Heart className="size-4" />
            <Bookmark className="size-4" />
          </div>
        </div>
      </article>
      <p className={cn("mt-2 text-right text-xs", over ? "text-danger" : "text-subtle")} data-testid="micro-count">
        {fmt(over ? p.overLimit : p.charCount, { n: body.length, max: MICRO_LIMIT })}
      </p>
    </div>
  );
}

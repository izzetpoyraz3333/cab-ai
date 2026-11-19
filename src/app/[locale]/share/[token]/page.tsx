import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AdPreviews } from "@/components/campaigns/ad-previews";
import { PrintButton } from "@/components/share/print-button";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { getSharedCampaign, listShareFeedback } from "@/lib/data/share";
import { ShareFeedbackPanel } from "@/components/share/share-feedback";

/*
 * Read-only presentation of a shared campaign, laid out as slides. Prints one slide per page
 * (browser "Save as PDF"). Not indexed: the link is meant for the people it was sent to.
 */

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.shareDeck.meta, robots: { index: false, follow: false } };
}

export default function SharePage(props: PageProps<"/[locale]/share/[token]">) {
  return (
    <div className="min-h-dvh bg-bg [print-color-adjust:exact]">
      <Suspense fallback={<div className="mx-auto h-dvh max-w-5xl animate-pulse px-4 py-16" />}>
        <Deck params={props.params} />
      </Suspense>
    </div>
  );
}

async function Deck({ params }: Pick<PageProps<"/[locale]/share/[token]">, "params">) {
  const { token } = await params;
  const [shared, feedback, { t, locale }] = await Promise.all([getSharedCampaign(token), listShareFeedback(token), getT()]);
  if (!shared) notFound();
  const d = t.shareDeck;
  const c = shared.content;
  const colors = (shared.brand?.colors ?? []).filter((x) => /^#(?:[0-9a-f]{3}){1,2}$/i.test(x));
  const from = colors[0] ?? "#8b5cf6";
  const to = colors[1] ?? colors[0] ?? "#0ea5e9";
  const by = shared.author.display_name || shared.author.username;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-bg/80 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <Logo />
          <div className="flex items-center gap-2">
            <PrintButton />
            <Button asChild size="sm" className="max-sm:hidden">
              <Link href="/register">
                {d.tryIt} <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:py-12 print:space-y-0 print:p-0">
        <Slide className="relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
          <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/15 blur-3xl" />
          <div className="relative flex min-h-[inherit] flex-col justify-between gap-10">
            <p className="text-xs font-medium tracking-[0.25em] uppercase opacity-80">{shared.brand?.name ?? d.campaign}</p>
            <div>
              <p className="text-sm font-medium opacity-80">{d.concept}</p>
              <h1 className="mt-2 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">{c.concept.name}</h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed opacity-90 sm:text-lg">{c.summary}</p>
            </div>
            <p className="text-xs opacity-75">
              {shared.title} · {formatDate(shared.createdAt, locale)}
              {by ? ` · ${by}` : ""}
            </p>
          </div>
        </Slide>

        <Slide>
          <SlideLabel n={2}>{d.idea}</SlideLabel>
          <p className="mt-6 max-w-3xl text-xl leading-relaxed text-balance sm:text-2xl">{c.concept.description}</p>
        </Slide>

        <Slide>
          <SlideLabel n={3}>{d.headlines}</SlideLabel>
          <ol className="mt-6 space-y-5">
            {c.headlines.map((h, i) => (
              <li key={i} className="flex gap-4">
                <span className="font-mono text-sm text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                <p className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{h}</p>
              </li>
            ))}
          </ol>
        </Slide>

        <Slide>
          <SlideLabel n={4}>{d.copy}</SlideLabel>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {c.primaryTexts.map((p, i) => (
              <p key={i} className="rounded-xl bg-bg-subtle p-5 text-[15px] leading-relaxed whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {c.callsToAction.map((cta, i) => (
              <span key={i} className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-white">
                {cta}
              </span>
            ))}
          </div>
        </Slide>

        <Slide>
          <SlideLabel n={5}>{d.inContext}</SlideLabel>
          <div className="mt-6">
            <AdPreviews content={c} brand={shared.brand} />
          </div>
        </Slide>

        <Slide>
          <SlideLabel n={6}>{d.audience}</SlideLabel>
          <dl className="mt-6 grid gap-4 md:grid-cols-2">
            {c.audienceMessaging.map((a, i) => (
              <div key={i} className="rounded-xl border border-border p-5">
                <dt className="font-semibold">{a.segment}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted">{a.message}</dd>
              </div>
            ))}
          </dl>
          {c.platformAdaptations.length > 0 && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {c.platformAdaptations.map((p, i) => (
                <div key={i} className="rounded-xl bg-bg-subtle p-5">
                  <p className="text-xs font-medium tracking-wide text-accent-text uppercase">{p.platform}</p>
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{p.copy}</p>
                </div>
              ))}
            </div>
          )}
        </Slide>

        <Slide>
          <SlideLabel n={7}>{d.direction}</SlideLabel>
          <p className="mt-6 max-w-3xl text-lg leading-relaxed">{c.creativeDirection.visualStyle}</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {c.creativeDirection.imageIdeas.map((idea, i) => (
              <li key={i} className="rounded-xl border border-border p-4 text-sm leading-relaxed text-muted">
                {idea}
              </li>
            ))}
          </ul>
          {colors.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-3" aria-label={d.palette}>
              {colors.map((col) => (
                <span key={col} className="flex items-center gap-2 font-mono text-xs text-muted">
                  <span className="size-8 rounded-lg ring-1 ring-border-strong" style={{ background: col }} />
                  {col}
                </span>
              ))}
            </div>
          )}
          {c.hashtags.length > 0 && <p className="mt-6 text-sm text-secondary">{c.hashtags.join(" ")}</p>}
        </Slide>

        <ShareFeedbackPanel token={token} feedback={feedback} slides={[d.concept, d.idea, d.headlines, d.copy, d.inContext, d.audience, d.direction]} />

        <footer className="flex flex-col items-center gap-3 py-10 text-center print:hidden">
          <p className="text-sm text-muted">{d.madeWith}</p>
          <Button asChild>
            <Link href="/register">
              {d.tryIt} <ArrowRight />
            </Link>
          </Button>
        </footer>
      </main>
    </>
  );
}

function Slide({ children, className = "", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <section
      className={`min-h-[60vh] break-inside-avoid rounded-3xl border border-border bg-surface p-8 sm:p-12 print:min-h-screen print:break-after-page print:rounded-none print:border-0 ${className}`}
      style={style}
    >
      {children}
    </section>
  );
}

function SlideLabel({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-xs font-medium tracking-[0.2em] text-subtle uppercase">
      <span className="font-mono text-accent-text">{String(n).padStart(2, "0")}</span>
      {children}
    </p>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PrintButton } from "@/components/share/print-button";
import { Button } from "@/components/ui/button";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getBrandGuide } from "@/lib/data/share";
import { contrastRatio, hexToRgb } from "@/lib/color";

/* Public, read-only brand guide built from a brand profile; prints to PDF. Not indexed. */

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.brandGuide.meta, robots: { index: false, follow: false } };
}

export default function BrandGuidePage(props: PageProps<"/[locale]/brand-guide/[token]">) {
  return (
    <div className="min-h-dvh bg-bg [print-color-adjust:exact]">
      <Suspense fallback={<div className="mx-auto h-dvh max-w-4xl animate-pulse px-4 py-16" />}>
        <Guide params={props.params} />
      </Suspense>
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid rounded-3xl border border-border bg-surface p-8 sm:p-10 print:rounded-none print:border-0">
      <h2 className="flex items-center gap-3 text-xs font-medium tracking-[0.2em] text-subtle uppercase">
        <span className="font-mono text-accent-text">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

async function Guide({ params }: Pick<PageProps<"/[locale]/brand-guide/[token]">, "params">) {
  const { token } = await params;
  const [guide, { t, locale }] = await Promise.all([getBrandGuide(token), getT()]);
  if (!guide) notFound();
  const g = t.brandGuide;
  const colors = guide.colors.filter((c) => /^#(?:[0-9a-f]{3}){1,2}$/i.test(c));
  const [from, to] = [colors[0] ?? "#7c3aed", colors[1] ?? colors[0] ?? "#0ea5e9"];
  let n = 1;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-bg/80 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4">
          <Logo />
          <PrintButton />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:py-12 print:space-y-0 print:p-0">
        <section className="relative overflow-hidden rounded-3xl p-10 text-white sm:p-14 print:rounded-none" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
          <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/15 blur-3xl" />
          <p className="relative text-xs font-medium tracking-[0.25em] uppercase opacity-80">{g.eyebrow}</p>
          <h1 className="relative mt-4 text-5xl font-semibold tracking-tight sm:text-6xl" style={guide.typography ? { fontFamily: `${guide.typography.split(",")[0]}, inherit` } : undefined}>
            {guide.name}
          </h1>
          {guide.industry && <p className="relative mt-3 text-lg opacity-90">{guide.industry}</p>}
          <p className="relative mt-10 text-xs opacity-75">{fmt(g.updated, { date: formatDate(guide.updated_at, locale) })}</p>
        </section>

        {(guide.description || guide.products || guide.audience) && (
          <Section n={n++} title={g.about}>
            <dl className="grid gap-6 md:grid-cols-3">
              {(
                [
                  [g.description, guide.description],
                  [g.products, guide.products],
                  [g.audience, guide.audience],
                ] as const
              ).map(([label, value]) =>
                value ? (
                  <div key={label}>
                    <dt className="text-xs text-subtle">{label}</dt>
                    <dd className="mt-1.5 text-sm leading-relaxed whitespace-pre-line">{value}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </Section>
        )}

        {colors.length > 0 && (
          <Section n={n++} title={g.colors}>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {colors.map((c) => {
                const rgb = hexToRgb(c);
                const onWhite = contrastRatio(c, "#ffffff");
                const onBlack = contrastRatio(c, "#000000");
                return (
                  <li key={c} className="overflow-hidden rounded-2xl border border-border">
                    <div className="h-28" style={{ background: c }} />
                    <div className="space-y-1 p-4 font-mono text-xs">
                      <p className="text-sm font-semibold text-text">{c.toUpperCase()}</p>
                      <p className="text-muted">RGB {rgb.r}, {rgb.g}, {rgb.b}</p>
                      <p className="text-muted">{fmt(g.contrast, { white: onWhite.toFixed(1), black: onBlack.toFixed(1) })}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        {guide.typography && (
          <Section n={n++} title={g.typography}>
            <p className="text-4xl font-semibold" style={{ fontFamily: `${guide.typography.split(",")[0]}, inherit` }}>
              Aa Bb Cc 123
            </p>
            <p className="mt-3 font-mono text-sm text-muted">{guide.typography}</p>
            <p className="mt-1 text-xs text-subtle">{g.typographyNote}</p>
          </Section>
        )}

        {(guide.tone || guide.personality || guide.language) && (
          <Section n={n++} title={g.voice}>
            <dl className="grid gap-6 md:grid-cols-3">
              {(
                [
                  [g.tone, guide.tone],
                  [g.personality, guide.personality],
                  [g.language, guide.language ? (t.options.languages as Record<string, string>)[guide.language] ?? guide.language : null],
                ] as const
              ).map(([label, value]) =>
                value ? (
                  <div key={label}>
                    <dt className="text-xs text-subtle">{label}</dt>
                    <dd className="mt-1.5 text-lg leading-snug">{value}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </Section>
        )}

        {(guide.preferred.length > 0 || guide.forbidden.length > 0) && (
          <Section n={n++} title={g.words}>
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-success">
                  <Check className="size-4" aria-hidden /> {g.say}
                </h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {guide.preferred.map((w) => (
                    <li key={w} className="rounded-lg bg-success-soft px-3 py-1.5 text-sm text-success">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-danger">
                  <X className="size-4" aria-hidden /> {g.neverSay}
                </h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {guide.forbidden.map((w) => (
                    <li key={w} className="rounded-lg bg-danger-soft px-3 py-1.5 text-sm text-danger line-through">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Section>
        )}

        <footer className="flex flex-col items-center gap-3 py-10 text-center print:hidden">
          <p className="text-sm text-muted">{g.madeWith}</p>
          <Button asChild variant="secondary">
            <Link href="/register">
              {t.shareDeck.tryIt} <ArrowRight />
            </Link>
          </Button>
        </footer>
      </main>
    </>
  );
}

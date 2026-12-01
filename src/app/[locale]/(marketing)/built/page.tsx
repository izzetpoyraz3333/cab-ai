import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Database, KeyRound, Layers, Lock, ShieldCheck, TestTube2, Workflow } from "lucide-react";
import { ArchitectureDiagram } from "@/components/marketing/architecture-diagram";
import { PageIntro } from "@/components/marketing/page-intro";
import { Reveal } from "@/components/marketing/reveal";
import { SectionHeading } from "@/components/marketing/sections";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";

/*
 * "How it's built": the engineering behind Cab Ai for technical visitors. Static content (no
 * runtime data), so it prerenders. Figures are as of the date shown on the page.
 */

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.built.meta, description: t.built.body };
}

const LAYER_ICONS = [Lock, KeyRound, Database, ShieldCheck, Workflow, Activity];

export default async function BuiltPage() {
  const { t } = await getT();
  const b = t.built;
  return (
    <>
      <PageIntro eyebrow={b.eyebrow} title={b.title} description={b.body} />
      <div className="mx-auto max-w-6xl space-y-24 px-4 pb-24 sm:px-6">
        <Reveal>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {b.numbers.map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-border bg-surface p-6">
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="block text-3xl font-semibold tracking-tight text-gradient">{value}</span>
                  <span className="mt-1 block text-sm text-muted">{label}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-subtle">{b.numbersNote}</p>
        </Reveal>

        <section>
          <SectionHeading eyebrow={b.archEyebrow} title={b.archTitle} description={b.archBody} />
          <Reveal className="rounded-3xl border border-border bg-bg-subtle p-4 sm:p-8">
            <ArchitectureDiagram labels={b.diagram} />
          </Reveal>
          <ol className="mt-6 grid gap-3 md:grid-cols-2">
            {b.flow.map((step, i) => (
              <li key={step} className="flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed text-muted">
                <span className="font-mono text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                {step}
              </li>
            ))}
          </ol>
        </section>

        <section>
          <SectionHeading eyebrow={b.securityEyebrow} title={b.securityTitle} description={b.securityBody} />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {b.layers.map(([title, body], i) => {
              const Icon = LAYER_ICONS[i % LAYER_ICONS.length];
              return (
                <Reveal as="li" key={title} delay={i * 0.04} className="rounded-2xl border border-border bg-surface p-6">
                  <Icon className="size-5 text-accent-text" aria-hidden />
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </Reveal>
              );
            })}
          </ul>
        </section>

        <section className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading align="left" eyebrow={b.decisionsEyebrow} title={b.decisionsTitle} />
          <dl className="space-y-5">
            {b.decisions.map(([q, a]) => (
              <div key={q} className="rounded-2xl border border-border bg-surface p-6">
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <SectionHeading eyebrow={b.stackEyebrow} title={b.stackTitle} />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {b.stack.map(([name, role]) => (
              <li key={name} className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
                <Layers className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
                <span>
                  <span className="block text-sm font-medium">{name}</span>
                  <span className="block text-xs text-subtle">{role}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="testing" className="rounded-3xl border border-border bg-gradient-to-br from-accent/10 to-surface p-8 sm:p-10">
          <TestTube2 className="size-6 text-accent-text" aria-hidden />
          <h2 id="testing" className="mt-4 text-2xl font-semibold tracking-tight">
            {b.testingTitle}
          </h2>
          <ul className="mt-5 grid gap-2 text-sm text-muted md:grid-cols-2">
            {b.testing.map((x) => (
              <li key={x} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden /> {x}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/status">{b.statusCta}</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/#demo">{b.demoCta}</Link>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}

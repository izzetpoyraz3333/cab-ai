import type { Metadata } from "next";
import { Check } from "lucide-react";
import { capabilityIcons, capabilityIds } from "@/components/marketing/capability-icons";
import { PageIntro } from "@/components/marketing/page-intro";
import { Reveal } from "@/components/marketing/reveal";
import { ComparisonTable, FinalCta, TrustSection } from "@/components/marketing/sections";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.marketing.features.metaTitle, description: t.marketing.features.metaDescription };
}

export default async function FeaturesPage() {
  const { t } = await getT();
  const f = t.marketing.features;
  return (
    <>
      <PageIntro eyebrow={f.eyebrow} title={f.title} description={f.body} />
      <nav aria-label={f.eyebrow} className="mx-auto mb-12 flex max-w-5xl flex-wrap justify-center gap-2 px-4">
        {capabilityIds.map((id) => {
          const Icon = capabilityIcons[id];
          return (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-border-strong hover:text-text"
            >
              <Icon className="size-3.5" aria-hidden /> {t.marketing.capabilities[id].name}
            </a>
          );
        })}
      </nav>
      <section className="px-4 pb-24 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-5">
          {capabilityIds.map((id, i) => {
            const cap = t.marketing.capabilities[id];
            const Icon = capabilityIcons[id];
            return (
              <Reveal key={id} as="section" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-7 sm:p-9">
                <div id={id} className="grid gap-8 md:grid-cols-[1fr_1fr] md:items-start">
                  <div className={i % 2 === 1 ? "md:order-2" : undefined}>
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-text">
                        <Icon className="size-4.5" aria-hidden />
                      </span>
                      <p className="text-sm font-medium text-accent-text">{cap.name}</p>
                    </div>
                    <h2 className="mt-5 text-2xl font-semibold tracking-tight">{cap.headline}</h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-muted">{cap.body}</p>
                    <h3 className="mt-6 text-xs font-medium tracking-wide text-subtle uppercase">{f.whatYouGet}</h3>
                    <ul className="mt-3 space-y-2">
                      {cap.points.map((p) => (
                        <li key={p} className="flex items-center gap-2.5 text-sm">
                          <Check className="size-4 text-accent-text" aria-hidden />
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-border bg-bg-subtle p-5">
                    <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">{f.howItWorks}</h3>
                    <ol className="mt-4 space-y-3">
                      {cap.steps.map((step, n) => (
                        <li key={step} className="flex gap-3 text-sm">
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft font-mono text-[11px] text-accent-text">
                            {n + 1}
                          </span>
                          <span className="pt-0.5">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>
      <TrustSection />
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <ComparisonTable />
        </div>
      </section>
      <FinalCta />
    </>
  );
}

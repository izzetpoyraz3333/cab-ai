import Link from "next/link";
import { ArrowRight, Box, Check, Palette, Sparkles } from "lucide-react";
import { capabilityIcons } from "@/components/marketing/capability-icons";
import { Button } from "@/components/ui/button";
import { LiveDemo } from "@/components/marketing/live-demo";
import { ProductTour } from "@/components/marketing/product-tour";
import { ProductPreview } from "@/components/marketing/product-preview";
import { SceneViewer } from "@/components/three-d/scene-viewer";
import { showcaseScene } from "@/config/showcase-scene";
import { Reveal } from "@/components/marketing/reveal";
import { ComparisonTable, Faq, FinalCta, PricingGrid, SectionHeading, TrustSection } from "@/components/marketing/sections";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

export default async function HomePage() {
  const { t } = await getT();
  const m = t.marketing;
  return (
    <>
      <Hero />
      <TourSection />
      <DemoSection />
      <Capabilities />
      <ThreeDSection />
      <BrandDemo />
      <HowItWorks />
      <UseCases />
      <section className="px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <SectionHeading eyebrow={m.comparison.eyebrow} title={m.comparison.title} description={m.comparison.body} />
          <ComparisonTable />
        </div>
      </section>
      <TrustSection />
      <section className="px-4 py-24 sm:px-6" id="pricing">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow={m.pricingSection.eyebrow} title={m.pricingSection.title} description={m.pricingSection.body} />
          <PricingGrid />
        </div>
      </section>
      <Roadmap />
      <section className="px-4 py-24 sm:px-6">
        <SectionHeading eyebrow={m.faqSection.eyebrow} title={m.faqSection.title} />
        <Faq />
      </section>
      <FinalCta />
    </>
  );
}

async function Hero() {
  const { t } = await getT();
  const h = t.marketing.hero;
  return (
    <section className="relative overflow-hidden px-4 pt-16 pb-24 sm:px-6 sm:pt-24">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute top-[-200px] left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
      <div className="relative mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-3xl text-center">
          <Link
            href="/features"
            className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface/70 py-1 pr-3 pl-1 text-xs text-muted transition-colors hover:text-text"
          >
            <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-text">{h.badge}</span>
            <span className="sm:hidden">{h.badgeShort}</span>
            <span className="max-sm:hidden">{h.badgeLong}</span>
            <ArrowRight className="size-3" />
          </Link>
          <h1 className="mt-7 text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] sm:text-display">
            <span className="text-gradient">{h.titleLine1}</span>
            <br />
            {h.titleLine2}
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">{h.body}</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">
                {h.primary} <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="#demo">{h.secondary}</Link>
            </Button>
          </div>
          <p className="mt-5 text-xs text-subtle">{h.fineprint}</p>
        </Reveal>
        <Reveal delay={0.15} className="mx-auto mt-16 max-w-5xl">
          <ProductPreview />
          <p className="mt-4 text-center text-xs text-subtle">{h.previewCaption}</p>
        </Reveal>
      </div>
    </section>
  );
}

async function TourSection() {
  const { t } = await getT();
  return (
    <section className="px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={t.tour.eyebrow} title={t.tour.title} />
        <Reveal>
          <ProductTour />
        </Reveal>
      </div>
    </section>
  );
}

async function DemoSection() {
  const { t } = await getT();
  const d = t.demo;
  return (
    <section id="demo" className="scroll-mt-20 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={d.eyebrow} title={d.title} description={d.body} />
        <Reveal>
          <LiveDemo />
        </Reveal>
      </div>
    </section>
  );
}

async function ThreeDSection() {
  const { t } = await getT();
  const s = t.marketing.threeD;
  return (
    <section className="px-4 py-24 sm:px-6">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading align="left" eyebrow={s.eyebrow} title={s.title} description={s.body} />
          <ul className="-mt-6 space-y-2.5">
            {s.points.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-sm">
                <Box className="size-4 text-accent-text" aria-hidden /> {p}
              </li>
            ))}
          </ul>
          <Button asChild className="mt-8">
            <Link href="/dashboard/3d-lab">
              {s.cta} <ArrowRight />
            </Link>
          </Button>
        </div>
        <Reveal>
          <SceneViewer scene={showcaseScene} title={s.sceneTitle} lazy />
          <p className="mt-2 text-xs text-subtle">{s.caption}</p>
        </Reveal>
      </div>
    </section>
  );
}

async function Capabilities() {
  const { t } = await getT();
  const s = t.marketing.studio;
  const caps = t.marketing.capabilities;
  const primary = caps.campaign;
  const rest = (["visual", "brand", "prompts", "workspace", "assistant"] as const).map((id) => ({ id, ...caps[id] }));
  return (
    <section id="product" className="scroll-mt-20 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={s.eyebrow} title={s.title} description={s.body} />
        <Reveal className="mb-5 grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-2">
          <div className="p-8 sm:p-10">
            <Sparkles className="size-6 text-accent-text" aria-hidden />
            <p className="mt-5 text-sm font-medium text-accent-text">{primary.name}</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight">{primary.headline}</h3>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">{primary.body}</p>
            <ul className="mt-6 space-y-2">
              {primary.points.map((p) => (
                <li key={p} className="flex items-center gap-2.5 text-sm">
                  <Check className="size-4 text-accent-text" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative border-t border-border bg-bg-subtle p-8 lg:border-t-0 lg:border-l" aria-hidden>
            <div className="space-y-3 font-mono text-[12px] leading-relaxed">
              <p className="text-subtle">{s.structuredOutput}</p>
              {s.outputRows.map(([k, v]) => (
                <p key={k}>
                  <span className="text-accent-text">{k}</span>
                  <span className="text-subtle">: </span>
                  <span className="text-muted">{v}</span>
                </p>
              ))}
            </div>
          </div>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((cap, i) => {
            const Icon = capabilityIcons[cap.id];
            return (
              <Reveal
                key={cap.id}
                delay={i * 0.05}
                className={cn("rounded-2xl border border-border bg-surface p-7 transition-colors hover:border-border-strong", i === 0 && "lg:col-span-2")}
              >
                <Icon className="size-5 text-accent-text" aria-hidden />
                <p className="mt-4 text-sm font-medium text-muted">{cap.name}</p>
                <h3 className="mt-1.5 text-lg font-semibold tracking-tight">{cap.headline}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{cap.body}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

async function BrandDemo() {
  const { t } = await getT();
  const d = t.marketing.brandDemo;
  return (
    <section className="px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={d.eyebrow} title={d.title} description={d.body} />
        <Reveal className="mx-auto max-w-5xl">
          <p className="mb-5 text-center font-mono text-xs text-subtle">{d.brief}</p>
          <div className="grid gap-5 lg:grid-cols-[1fr_1fr_0.8fr]">
            <figure className="rounded-2xl border border-border bg-surface p-6">
              <figcaption className="text-xs font-medium tracking-wide text-subtle uppercase">{d.genericLabel}</figcaption>
              <blockquote className="mt-4 text-[15px] leading-relaxed text-muted">“{d.generic}”</blockquote>
            </figure>
            <figure className="rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/10 to-surface p-6">
              <figcaption className="text-xs font-medium tracking-wide text-accent-text uppercase">{d.brandedLabel}</figcaption>
              <blockquote className="mt-4 text-[15px] leading-relaxed">“{d.branded}”</blockquote>
            </figure>
            <div className="rounded-2xl border border-border bg-bg-subtle p-6">
              <p className="text-xs font-medium tracking-wide text-subtle uppercase">{d.profileTitle}</p>
              <ul className="mt-4 space-y-2.5 text-sm text-muted">
                {d.profile.map((line) => (
                  <li key={line} className="flex gap-2">
                    <Palette className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-subtle">{d.disclaimer}</p>
        </Reveal>
      </div>
    </section>
  );
}

async function HowItWorks() {
  const { t } = await getT();
  const h = t.marketing.how;
  return (
    <section className="border-y border-border bg-bg-subtle px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={h.eyebrow} title={h.title} />
        <ol className="grid gap-5 md:grid-cols-3">
          {h.steps.map((step, i) => (
            <Reveal as="li" key={step.title} delay={i * 0.08} className="relative rounded-2xl border border-border bg-surface p-7">
              <span className="font-mono text-sm text-accent-text">0{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

async function UseCases() {
  const { t } = await getT();
  const u = t.marketing.useCases;
  return (
    <section className="px-4 py-24 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <SectionHeading align="left" eyebrow={u.eyebrow} title={u.title} description={u.body} />
        <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
          {u.items.map((item) => (
            <div key={item.who} className="bg-surface p-7">
              <h3 className="font-semibold">{item.who}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.what}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

async function Roadmap() {
  const { t } = await getT();
  const r = t.marketing.roadmap;
  return (
    <section className="px-4 pb-8 sm:px-6">
      <Reveal className="mx-auto max-w-4xl rounded-2xl border border-dashed border-border-strong p-8">
        <p className="text-xs font-medium tracking-[0.14em] text-accent-text uppercase">{r.eyebrow}</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">{r.title}</h2>
        <p className="mt-1 text-sm text-muted">{r.body}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {r.items.map((item) => (
            <li key={item} className="flex items-center gap-2.5 text-sm">
              <span className="size-1.5 rounded-full bg-secondary" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

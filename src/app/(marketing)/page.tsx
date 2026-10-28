import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductPreview } from "@/components/marketing/product-preview";
import { Reveal } from "@/components/marketing/reveal";
import {
  ComparisonTable,
  Faq,
  FinalCta,
  PricingGrid,
  SectionHeading,
} from "@/components/marketing/sections";
import { capabilities, steps, useCases } from "@/content/marketing";
import { cn } from "@/lib/utils";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Capabilities />
      <HowItWorks />
      <UseCases />
      <section className="px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <SectionHeading
            eyebrow="Why VYRA"
            title="One workspace instead of five tabs."
            description="A general chatbot forgets your brand between conversations. Point tools don't talk to each other. VYRA keeps the context and the results together."
          />
          <ComparisonTable />
        </div>
      </section>
      <section className="px-4 py-24 sm:px-6" id="pricing">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            eyebrow="Pricing"
            title="Start free. Upgrade when it pays for itself."
            description="Paid plans are not open yet — the Free plan includes every tool so you can judge the output on real work."
          />
          <PricingGrid />
        </div>
      </section>
      <section className="px-4 py-24 sm:px-6">
        <SectionHeading eyebrow="FAQ" title="Questions, answered." />
        <Faq />
      </section>
      <FinalCta />
    </>
  );
}

function Hero() {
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
            <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-text">New</span>
            <span className="sm:hidden">Meet the VYRA studio</span>
            <span className="max-sm:hidden">Campaign Studio, Visual Lab and Brand Intelligence</span>
            <ArrowRight className="size-3" />
          </Link>
          <h1 className="mt-7 text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] sm:text-display">
            <span className="text-gradient">Your ideas.</span>
            <br />
            Amplified by AI.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            VYRA turns a short brief into on-brand campaigns, copy variations and art-directed image prompts — and keeps
            every result organised so you can refine and reuse it.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">
                Start creating <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="#product">Explore the studio</Link>
            </Button>
          </div>
          <p className="mt-5 text-xs text-subtle">Free plan · No credit card required</p>
        </Reveal>
        <Reveal delay={0.15} className="mx-auto mt-16 max-w-5xl">
          <ProductPreview />
          <p className="mt-4 text-center text-xs text-subtle">Illustrative preview of the Campaign Studio interface.</p>
        </Reveal>
      </div>
    </section>
  );
}

function Capabilities() {
  const [primary, ...rest] = capabilities;
  return (
    <section id="product" className="scroll-mt-20 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="The studio"
          title="Tools that share one understanding of your brand."
          description="Each tool is useful on its own. Together they remove the copy-paste between brief, copy, visuals and archive."
        />
        <Reveal className="mb-5 grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-2">
          <div className="p-8 sm:p-10">
            <primary.icon className="size-6 text-accent-text" aria-hidden />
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
              <p className="text-subtle">{"// structured output"}</p>
              {[
                ["concept", "“Own the commute”"],
                ["headlines", "3 variations"],
                ["primaryTexts", "3 variations"],
                ["callsToAction", "“Book a test ride”, …"],
                ["platformAdaptations", "Instagram · LinkedIn"],
                ["creativeDirection", "Dawn light, motion blur…"],
              ].map(([k, v]) => (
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
          {rest.map((cap, i) => (
            <Reveal
              key={cap.id}
              delay={i * 0.05}
              className={cn(
                "rounded-2xl border border-border bg-surface p-7 transition-colors hover:border-border-strong",
                i === 0 && "lg:col-span-2",
              )}
            >
              <cap.icon className="size-5 text-accent-text" aria-hidden />
              <p className="mt-4 text-sm font-medium text-muted">{cap.name}</p>
              <h3 className="mt-1.5 text-lg font-semibold tracking-tight">{cap.headline}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{cap.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="border-y border-border bg-bg-subtle px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow="How it works" title="Three steps from idea to publish-ready." />
        <ol className="grid gap-5 md:grid-cols-3">
          {steps.map((step, i) => (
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

function UseCases() {
  return (
    <section className="px-4 py-24 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <SectionHeading
          align="left"
          eyebrow="Use cases"
          title="Built for people who ship creative work."
          description="Whether you are one person or an agency, the workflow is the same: brief, generate, refine, reuse."
        />
        <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
          {useCases.map((u) => (
            <div key={u.who} className="bg-surface p-7">
              <h3 className="font-semibold">{u.who}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{u.what}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

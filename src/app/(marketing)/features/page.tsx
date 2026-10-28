import type { Metadata } from "next";
import { Check } from "lucide-react";
import { PageIntro } from "@/components/marketing/page-intro";
import { Reveal } from "@/components/marketing/reveal";
import { ComparisonTable, FinalCta } from "@/components/marketing/sections";
import { capabilities } from "@/content/marketing";

export const metadata: Metadata = {
  title: "Features",
  description: "Campaign Studio, Visual Lab, Brand Intelligence, Prompt Library and a creative workspace in one place.",
};

const platformFacts = [
  "Row-level security on every table — your content is only readable by your account",
  "Credits are reserved before a generation and refunded automatically if it fails",
  "Every AI response is validated against a schema before it is shown or saved",
  "Your API keys and the AI provider stay on the server — never in your browser",
];

export default function FeaturesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Features"
        title="Everything between the brief and the final asset."
        description="Six connected tools that share your brand context and save every result."
      />
      <section className="px-4 pb-24 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-5">
          {capabilities.map((cap, i) => (
            <Reveal
              key={cap.id}
              className="grid gap-6 rounded-2xl border border-border bg-surface p-7 sm:p-9 md:grid-cols-[1fr_1.1fr] md:items-center"
            >
              <div className={i % 2 === 1 ? "md:order-2" : undefined}>
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-text">
                    <cap.icon className="size-4.5" aria-hidden />
                  </span>
                  <p className="text-sm font-medium text-accent-text">{cap.name}</p>
                </div>
                <h2 className="mt-5 text-2xl font-semibold tracking-tight">{cap.headline}</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{cap.body}</p>
              </div>
              <ul className="space-y-2 rounded-xl border border-border bg-bg-subtle p-5">
                {cap.points.map((p) => (
                  <li key={p} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm">
                    <Check className="size-4 text-accent-text" aria-hidden />
                    {p}
                  </li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="border-y border-border bg-bg-subtle px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-semibold tracking-tight">Built on careful foundations</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {platformFacts.map((f) => (
              <li key={f} className="flex gap-3 rounded-xl border border-border bg-surface p-5 text-sm text-muted">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <ComparisonTable />
        </div>
      </section>
      <FinalCta />
    </>
  );
}

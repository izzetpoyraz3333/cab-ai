import Link from "next/link";
import { ArrowRight, Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/surfaces";
import { plans, type PlanPresentation } from "@/config/plans";
import { comparison, faqs } from "@/content/marketing";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "left";
}) {
  return (
    <Reveal className={cn("mb-12 max-w-2xl", align === "center" && "mx-auto text-center")}>
      <p className="text-xs font-medium tracking-[0.14em] text-accent-text uppercase">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {description && <p className="mt-4 text-[15px] leading-relaxed text-muted">{description}</p>}
    </Reveal>
  );
}

export function PlanCard({ plan, cta = true }: { plan: PlanPresentation; cta?: boolean }) {
  return (
    <div
      className={cn(
        "relative flex flex-col rounded-2xl border bg-surface p-6",
        plan.highlighted
          ? "border-accent/50 shadow-[0_0_0_1px_rgb(139_92_246/0.25),0_24px_60px_-24px_rgb(139_92_246/0.5)]"
          : "border-border",
      )}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">{plan.name}</h3>
        {plan.price === null && <Badge tone="accent">Coming soon</Badge>}
      </div>
      <p className="mt-2 min-h-10 text-sm text-muted">{plan.summary}</p>
      <p className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight">{plan.price ?? "—"}</span>
        {plan.price && plan.cadence && <span className="text-sm text-subtle">{plan.cadence}</span>}
      </p>
      {plan.price === null && <p className="mt-1 text-xs text-subtle">Pricing will be announced at launch.</p>}
      <ul className="mt-6 flex-1 space-y-2.5">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-2.5 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            <span className="text-muted">{f}</span>
          </li>
        ))}
      </ul>
      {cta &&
        (plan.price === null ? (
          <Button asChild variant="secondary" className="mt-8">
            <Link href={`/contact?topic=${plan.id}`}>Join the waitlist</Link>
          </Button>
        ) : (
          <Button asChild className="mt-8">
            <Link href="/register">Start for free</Link>
          </Button>
        ))}
    </div>
  );
}

export function PricingGrid() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {plans.map((plan, i) => (
        <Reveal key={plan.id} delay={i * 0.06} className="flex">
          <div className="flex w-full flex-col">
            <PlanCard plan={plan} />
          </div>
        </Reveal>
      ))}
    </div>
  );
}

export function ComparisonTable() {
  const cell = (v: boolean | "partial") =>
    v === true ? (
      <Check className="mx-auto size-4 text-success" aria-label="Yes" />
    ) : v === "partial" ? (
      <span className="text-xs text-warning">Partly</span>
    ) : (
      <Minus className="mx-auto size-4 text-subtle" aria-label="No" />
    );
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">How VYRA AI compares to other approaches</caption>
        <thead>
          <tr className="border-b border-border bg-surface">
            <th scope="col" className="px-5 py-4 text-left font-medium text-muted">
              Capability
            </th>
            {comparison.columns.map((c, i) => (
              <th
                key={c}
                scope="col"
                className={cn("px-5 py-4 text-center font-medium", i === 0 ? "text-accent-text" : "text-muted")}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.rows.map((row) => (
            <tr key={row.label} className="border-b border-border last:border-0">
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                {row.label}
              </th>
              {row.values.map((v, i) => (
                <td key={i} className={cn("px-5 py-3.5 text-center", i === 0 && "bg-accent-soft/40")}>
                  {cell(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Faq() {
  return (
    <div className="mx-auto max-w-3xl divide-y divide-border rounded-2xl border border-border bg-surface">
      {faqs.map((item) => (
        <details key={item.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded text-[15px] font-medium">
            {item.q}
            <span
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-full border border-border-strong text-muted transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

export function FinalCta() {
  return (
    <section className="px-4 py-24 sm:px-6">
      <Reveal className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border-strong bg-surface px-6 py-16 text-center sm:px-12">
        <div className="absolute inset-0 -z-0 bg-[radial-gradient(ellipse_at_bottom,rgb(139_92_246/0.25),transparent_60%)]" />
        <div className="relative">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Bring your next idea to life.</h2>
          <p className="mx-auto mt-4 max-w-lg text-[15px] text-muted">
            Create a free account, set up your brand in a few minutes and generate your first campaign today.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">
                Start creating <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/pricing">See plans</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

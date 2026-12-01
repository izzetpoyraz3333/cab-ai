import Link from "next/link";
import { ArrowRight, Check, Minus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/surfaces";
import { plans, type PlanPresentation } from "@/config/plans";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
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

export async function PlanCard({ plan, cta = true, current = false }: { plan: PlanPresentation; cta?: boolean; current?: boolean }) {
  const { t } = await getT();
  const copy = t.plans[plan.id];
  const m = t.marketing.plan;
  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl border bg-surface p-6",
        plan.highlighted ? "border-accent/50 shadow-[0_0_0_1px_rgb(139_92_246/0.25),0_24px_60px_-24px_rgb(139_92_246/0.5)]" : "border-border",
      )}
    >
      {current && (
        <Badge tone="success" className="absolute -top-2.5 left-5">
          {m.current}
        </Badge>
      )}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">{copy.name}</h3>
        {plan.price === null && <Badge tone="accent">{m.comingSoon}</Badge>}
      </div>
      <p className="mt-2 min-h-10 text-sm text-muted">{copy.summary}</p>
      <p className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight">{plan.price ?? "—"}</span>
        {plan.price && copy.cadence && <span className="text-sm text-subtle">{copy.cadence}</span>}
      </p>
      {plan.price === null && <p className="mt-1 text-xs text-subtle">{m.announced}</p>}
      <ul className="mt-6 flex-1 space-y-2.5">
        {copy.features.map((feature) => (
          <li key={feature} className="flex gap-2.5 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            <span className="text-muted">{feature}</span>
          </li>
        ))}
      </ul>
      {cta &&
        (plan.price === null ? (
          <Button asChild variant="secondary" className="mt-8">
            <Link href={`/contact?topic=${plan.id}`}>{m.waitlist}</Link>
          </Button>
        ) : (
          <Button asChild className="mt-8">
            <Link href="/register">{m.startFree}</Link>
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

/** Each comparison row lists [Cab Ai, chatbot, point tools]. */
const comparisonValues: (boolean | "partial")[][] = [
  [true, false, "partial"],
  [true, false, true],
  [true, false, false],
  [true, false, true],
  [true, "partial", false],
  [true, "partial", "partial"],
];

export async function ComparisonTable() {
  const { t } = await getT();
  const c = t.marketing.comparison;
  const cell = (v: boolean | "partial") =>
    v === true ? (
      <Check className="mx-auto size-4 text-success" aria-label={t.common.yes} />
    ) : v === "partial" ? (
      <span className="text-xs text-warning">{t.common.partly}</span>
    ) : (
      <Minus className="mx-auto size-4 text-subtle" aria-label={t.common.no} />
    );
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">{c.caption}</caption>
        <thead>
          <tr className="border-b border-border bg-surface">
            <th scope="col" className="px-5 py-4 text-left font-medium text-muted">
              {c.capability}
            </th>
            {c.columns.map((col, i) => (
              <th key={col} scope="col" className={cn("px-5 py-4 text-center font-medium", i === 0 ? "text-accent-text" : "text-muted")}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.rows.map((row, r) => (
            <tr key={row} className="border-b border-border last:border-0">
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                {row}
              </th>
              {comparisonValues[r].map((v, i) => (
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

/** Plan-by-plan comparison for the pricing page. Values come from plan config. */
export async function PlanComparison() {
  const { t, locale } = await getT();
  const rows = t.marketing.pricing.compareRows;
  const values = plans.map((p) => [
    formatNumber(p.monthlyCredits, locale),
    formatNumber(p.limits.brands, locale),
    formatNumber(p.limits.projects, locale),
    true,
    true,
    true,
    true,
  ]);
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">{t.marketing.pricing.compareTitle}</caption>
        <thead>
          <tr className="border-b border-border bg-surface">
            <th scope="col" className="px-5 py-4 text-left font-medium text-muted">
              {t.marketing.comparison.capability}
            </th>
            {plans.map((p) => (
              <th key={p.id} scope="col" className={cn("px-5 py-4 text-center font-medium", p.highlighted && "text-accent-text")}>
                {t.plans[p.id].name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={row} className="border-b border-border last:border-0">
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                {row}
              </th>
              {values.map((v, i) => (
                <td key={i} className="px-5 py-3.5 text-center tabular-nums">
                  {v[r] === true ? <Check className="mx-auto size-4 text-success" aria-label={t.common.yes} /> : v[r]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function Faq() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl divide-y divide-border rounded-2xl border border-border bg-surface">
      {t.marketing.faqs.map((item) => (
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

export async function TrustSection() {
  const { t } = await getT();
  const s = t.marketing.trust;
  return (
    <section className="border-y border-border bg-bg-subtle px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading eyebrow={s.eyebrow} title={s.title} />
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {s.items.map((item, i) => (
            <Reveal as="li" key={item.title} delay={i * 0.05} className="rounded-2xl border border-border bg-surface p-6">
              <ShieldCheck className="size-5 text-success" aria-hidden />
              <h3 className="mt-4 font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export async function FinalCta() {
  const { t } = await getT();
  const c = t.marketing.finalCta;
  return (
    <section className="px-4 py-24 sm:px-6">
      <Reveal className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border-strong bg-surface px-6 py-16 text-center sm:px-12">
        <div className="absolute inset-0 -z-0 bg-[radial-gradient(ellipse_at_bottom,rgb(139_92_246/0.25),transparent_60%)]" />
        <div className="relative">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{c.title}</h2>
          <p className="mx-auto mt-4 max-w-lg text-[15px] text-muted">{c.body}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">
                {c.primary} <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/pricing">{c.secondary}</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

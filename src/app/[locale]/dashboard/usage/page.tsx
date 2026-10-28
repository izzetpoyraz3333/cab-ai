import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { getFeatureCosts, getUsageBreakdown } from "@/lib/data/usage";
import { fmt } from "@/i18n";
import { formatDate, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.usage.metaTitle };
}

export default async function UsagePage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.usage.title}
        description={t.usage.description}
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <UsageBody />
      </Suspense>
    </>
  );
}

async function UsageBody() {
  const [{ usage, byFeature }, costs, { t, locale }] = await Promise.all([getUsageBreakdown(), getFeatureCosts(), getT()]);
  const u = t.usage;
  const features = t.features as Record<string, string>;
  if (!usage) return <p className="text-sm text-muted">{u.unavailable}</p>;
  const pct = usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  const resetDate = new Date(`${usage.periodEnd}T00:00:00Z`);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">{u.thisMonth}</h2>
          <Badge tone="accent">{fmt(u.plan, { plan: (t.plans as Record<string, { name: string }>)[usage.planId]?.name ?? usage.planName })}</Badge>
        </div>
        <p className="mt-5 text-4xl font-semibold tracking-tight tabular-nums">
          {formatNumber(usage.used, locale)} <span className="text-lg font-normal text-subtle">{fmt(u.usedOf, { limit: formatNumber(usage.limit, locale) })}</span>
        </p>
        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-raised"
          role="progressbar"
          aria-label={u.progress}
          aria-valuemin={0}
          aria-valuemax={usage.limit}
          aria-valuenow={usage.used}
        >
          <div className={cn("h-full rounded-full", pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-accent")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3 text-sm text-muted">
          {fmt(u.leftResets, { n: formatNumber(usage.remaining, locale), date: formatDate(resetDate, locale) })}
        </p>
        <h3 className="mt-8 text-xs font-medium tracking-wide text-subtle uppercase">{u.byTool}</h3>
        {byFeature.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{u.noneYet}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {byFeature.map(([feature, units]) => (
              <li key={feature}>
                <div className="flex justify-between text-sm">
                  <span>{features[feature] ?? feature}</span>
                  <span className="tabular-nums text-muted">{formatNumber(units, locale)}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-raised">
                  <div className="h-full rounded-full bg-secondary" style={{ width: `${usage.used > 0 ? (units / usage.used) * 100 : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="space-y-6">
        <Card className="p-6">
          <h2 className="text-[15px] font-semibold">{u.costs}</h2>
          <ul className="mt-4 divide-y divide-border text-sm">
            {costs.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5">
                <span>{features[c.id] ?? c.name}</span>
                {c.enabled ? <span className="tabular-nums">{fmt(t.common.credits, { n: c.credit_cost })}</span> : <Badge tone="warning">{u.disabled}</Badge>}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6">
          <h2 className="text-[15px] font-semibold">{u.needMore}</h2>
          <p className="mt-2 text-sm text-muted">{u.needMoreBody}</p>
          <Link href="/dashboard/billing" className="mt-3 inline-block text-sm text-accent-text hover:underline">
            {u.seePlans}
          </Link>
        </Card>
      </div>
    </div>
  );
}

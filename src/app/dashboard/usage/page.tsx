import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { featureLabels } from "@/components/dashboard/labels";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { getFeatureCosts, getUsageBreakdown } from "@/lib/data/usage";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Usage" };

export default function UsagePage() {
  return (
    <>
      <PageHeader
        title="Usage"
        description="Credits are reserved when a generation starts and refunded automatically if it fails. Allowances reset on the 1st of each month (UTC)."
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <UsageBody />
      </Suspense>
    </>
  );
}

async function UsageBody() {
  const [{ usage, byFeature }, costs] = await Promise.all([getUsageBreakdown(), getFeatureCosts()]);
  if (!usage) return <p className="text-sm text-muted">Usage information is unavailable right now.</p>;
  const pct = usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  const resetDate = new Date(`${usage.periodEnd}T00:00:00Z`);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">This month</h2>
          <Badge tone="accent">{usage.planName} plan</Badge>
        </div>
        <p className="mt-5 text-4xl font-semibold tracking-tight tabular-nums">
          {formatNumber(usage.used)} <span className="text-lg font-normal text-subtle">/ {formatNumber(usage.limit)} credits used</span>
        </p>
        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-raised"
          role="progressbar"
          aria-label="Monthly credits used"
          aria-valuemin={0}
          aria-valuemax={usage.limit}
          aria-valuenow={usage.used}
        >
          <div className={cn("h-full rounded-full", pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-accent")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3 text-sm text-muted">
          {formatNumber(usage.remaining)} credits left · resets {formatDate(resetDate)}
        </p>
        <h3 className="mt-8 text-xs font-medium tracking-wide text-subtle uppercase">By tool</h3>
        {byFeature.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No credits used yet this month.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {byFeature.map(([feature, units]) => (
              <li key={feature}>
                <div className="flex justify-between text-sm">
                  <span>{featureLabels[feature] ?? feature}</span>
                  <span className="tabular-nums text-muted">{formatNumber(units)}</span>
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
          <h2 className="text-[15px] font-semibold">Credit costs</h2>
          <ul className="mt-4 divide-y divide-border text-sm">
            {costs.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5">
                <span>{featureLabels[c.id] ?? c.name}</span>
                {c.enabled ? <span className="tabular-nums">{c.credit_cost} credits</span> : <Badge tone="warning">Disabled</Badge>}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6">
          <h2 className="text-[15px] font-semibold">Need more?</h2>
          <p className="mt-2 text-sm text-muted">Pro and Team plans with larger allowances are coming soon.</p>
          <Link href="/dashboard/billing" className="mt-3 inline-block text-sm text-accent-text hover:underline">
            See plans
          </Link>
        </Card>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DailyVolumeChart } from "@/components/admin/daily-volume-chart";
import { Stat } from "@/components/admin/stat";
import { featureLabels, jobErrorLabels } from "@/components/dashboard/labels";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { getAdminOverview } from "@/lib/data/admin";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin" };

export default function AdminOverviewPage() {
  return (
    <>
      <PageHeader eyebrow="Administration" title="Overview" description="Live figures from the database. Generation metrics cover the last 30 days." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}

async function OverviewBody() {
  const o = await getAdminOverview();
  const s = o.summary;
  const successRate = s.total_jobs > 0 ? `${Math.round((s.succeeded / s.total_jobs) * 100)}%` : "—";
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Registered users" value={o.users} hint={`${o.newUsers} new in the last 7 days`} />
        <Stat label="Active generators (30d)" value={s.active_users} hint="Users with at least one generation" />
        <Stat label="Generations (30d)" value={s.total_jobs} hint={`${successRate} succeeded`} />
        <Stat label="Credits consumed (30d)" value={s.credits_used} hint="Net of refunds" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-6 text-[15px] font-semibold">Generations per day</h2>
          <DailyVolumeChart data={s.daily} />
        </Card>
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">Feature adoption (30d)</h2>
          {s.by_feature.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No generations yet.</p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {s.by_feature.map((f) => (
                <li key={f.feature} className="flex items-center justify-between">
                  <span>{featureLabels[f.feature] ?? f.feature}</span>
                  <span className="text-muted tabular-nums">
                    {f.jobs} <span className="text-xs text-subtle">({f.failed} failed)</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-border pt-4 text-center text-xs">
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.projects}</p>
              <p className="text-subtle">Projects</p>
            </div>
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.assets}</p>
              <p className="text-subtle">Saved assets</p>
            </div>
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.suspended}</p>
              <p className="text-subtle">Suspended</p>
            </div>
          </div>
        </Card>
      </div>
      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-[15px] font-semibold">Recent failures</h2>
          <Link href="/admin/usage" className="text-xs text-accent-text hover:underline">
            Usage details
          </Link>
        </div>
        {o.recentFailures.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">No failed generations in this window.</p>
        ) : (
          <ul className="divide-y divide-border">
            {o.recentFailures.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span>{featureLabels[j.feature] ?? j.feature}</span>
                <Badge tone="danger">{jobErrorLabels[j.error_code ?? ""] ?? j.error_code ?? "Failed"}</Badge>
                <span className="font-mono text-xs text-subtle">{j.model}</span>
                <span className="text-xs text-subtle">{formatDateTime(j.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

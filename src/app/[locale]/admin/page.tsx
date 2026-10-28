import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { DailyVolumeChart } from "@/components/admin/daily-volume-chart";
import { Stat } from "@/components/admin/stat";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { getAdminOverview } from "@/lib/data/admin";
import { fmt } from "@/i18n";
import { formatDateTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.overviewMeta };
}

export default async function AdminOverviewPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.overviewTitle} description={t.admin.overviewBody} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}

async function OverviewBody() {
  const [o, { t, locale }] = await Promise.all([getAdminOverview(), getT()]);
  const a = t.admin;
  const s = o.summary;
  const successRate = s.total_jobs > 0 ? fmt(a.succeededPct, { pct: Math.round((s.succeeded / s.total_jobs) * 100) }) : "—";
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={a.registeredUsers} value={o.users} hint={fmt(a.newUsers, { n: o.newUsers })} />
        <Stat label={a.activeGenerators} value={s.active_users} hint={a.activeGeneratorsHint} />
        <Stat label={a.generations30} value={s.total_jobs} hint={successRate} />
        <Stat label={a.credits30} value={s.credits_used} hint={a.netOfRefunds} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-6 text-[15px] font-semibold">{a.perDay}</h2>
          <DailyVolumeChart data={s.daily} />
        </Card>
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">{a.adoption}</h2>
          {s.by_feature.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{a.noGenerations}</p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {s.by_feature.map((f) => (
                <li key={f.feature} className="flex items-center justify-between">
                  <span>{(t.features as Record<string, string>)[f.feature] ?? f.feature}</span>
                  <span className="text-muted tabular-nums">
                    {f.jobs} <span className="text-xs text-subtle">{fmt(a.failedCount, { n: f.failed })}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-border pt-4 text-center text-xs">
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.projects}</p>
              <p className="text-subtle">{a.projects}</p>
            </div>
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.assets}</p>
              <p className="text-subtle">{a.savedAssets}</p>
            </div>
            <div>
              <p className="text-lg font-semibold tabular-nums">{o.suspended}</p>
              <p className="text-subtle">{a.suspended}</p>
            </div>
          </div>
        </Card>
      </div>
      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-[15px] font-semibold">{a.recentFailures}</h2>
          <Link href="/admin/usage" className="text-xs text-accent-text hover:underline">
            {a.usageDetails}
          </Link>
        </div>
        {o.recentFailures.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">{a.noFailures}</p>
        ) : (
          <ul className="divide-y divide-border">
            {o.recentFailures.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span>{(t.features as Record<string, string>)[j.feature] ?? j.feature}</span>
                <Badge tone="danger">{(t.jobErrors as Record<string, string>)[j.error_code ?? ""] ?? j.error_code ?? a.failed}</Badge>
                <span className="font-mono text-xs text-subtle">{j.model}</span>
                <span className="text-xs text-subtle">{formatDateTime(j.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

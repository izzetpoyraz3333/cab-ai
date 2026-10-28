import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { DailyVolumeChart } from "@/components/admin/daily-volume-chart";
import { Stat } from "@/components/admin/stat";
import { fmt } from "@/i18n";
import { PageHeader } from "@/components/ui/feedback";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getAdminUsageSummary } from "@/lib/data/admin";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.usageMeta };
}

export default async function AdminUsagePage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.usageTitle} description={t.admin.usageBody} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <UsageBody />
      </Suspense>
    </>
  );
}

async function UsageBody() {
  const [s, { t }] = await Promise.all([getAdminUsageSummary(30), getT()]);
  const a = t.admin;
  const failureRate = s.total_jobs ? `${((s.failed / s.total_jobs) * 100).toFixed(1)}%` : "—";
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={a.generations} value={s.total_jobs} />
        <Stat label={a.succeeded} value={s.succeeded} />
        <Stat label={a.failureRate} value={failureRate} hint={fmt(a.failedRefunded, { n: s.failed })} />
        <Stat label={a.netCredits} value={s.credits_used} />
      </div>
      <Card className="p-5">
        <h2 className="mb-6 text-[15px] font-semibold">{a.perDay}</h2>
        <DailyVolumeChart data={s.daily} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">{a.byFeature}</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-subtle">
              <tr>
                <th scope="col" className="py-2 font-medium">{a.feature}</th>
                <th scope="col" className="py-2 text-right font-medium">{a.jobs}</th>
                <th scope="col" className="py-2 text-right font-medium">{a.failed}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {s.by_feature.map((f) => (
                <tr key={f.feature}>
                  <td className="py-2">{(t.features as Record<string, string>)[f.feature] ?? f.feature}</td>
                  <td className="py-2 text-right tabular-nums">{f.jobs}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{f.failed}</td>
                </tr>
              ))}
              {s.by_feature.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-3 text-muted">{a.noData}</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">{a.failureReasons}</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-subtle">
              <tr>
                <th scope="col" className="py-2 font-medium">{a.reason}</th>
                <th scope="col" className="py-2 text-right font-medium">{a.count}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {s.by_error.map((e) => (
                <tr key={e.error_code ?? "unknown"}>
                  <td className="py-2">
                    {(t.jobErrors as Record<string, string>)[e.error_code ?? ""] ?? e.error_code ?? a.unknown}{" "}
                    <span className="font-mono text-xs text-subtle">{e.error_code}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{e.count}</td>
                </tr>
              ))}
              {s.by_error.length === 0 && (
                <tr>
                  <td colSpan={2} className="py-3 text-muted">{a.noFailures}</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

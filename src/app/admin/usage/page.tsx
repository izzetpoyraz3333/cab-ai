import type { Metadata } from "next";
import { Suspense } from "react";
import { DailyVolumeChart } from "@/components/admin/daily-volume-chart";
import { Stat } from "@/components/admin/stat";
import { featureLabels, jobErrorLabels } from "@/components/dashboard/labels";
import { PageHeader } from "@/components/ui/feedback";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getAdminUsageSummary } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Usage · Admin" };

export default function AdminUsagePage() {
  return (
    <>
      <PageHeader eyebrow="Administration" title="Usage" description="Generation volume, failures and credit consumption over the last 30 days." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <UsageBody />
      </Suspense>
    </>
  );
}

async function UsageBody() {
  const s = await getAdminUsageSummary(30);
  const failureRate = s.total_jobs ? `${((s.failed / s.total_jobs) * 100).toFixed(1)}%` : "—";
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Generations" value={s.total_jobs} />
        <Stat label="Succeeded" value={s.succeeded} />
        <Stat label="Failure rate" value={failureRate} hint={`${s.failed} failed (refunded)`} />
        <Stat label="Net credits used" value={s.credits_used} />
      </div>
      <Card className="p-5">
        <h2 className="mb-6 text-[15px] font-semibold">Generations per day</h2>
        <DailyVolumeChart data={s.daily} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">By feature</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-subtle">
              <tr>
                <th scope="col" className="py-2 font-medium">Feature</th>
                <th scope="col" className="py-2 text-right font-medium">Jobs</th>
                <th scope="col" className="py-2 text-right font-medium">Failed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {s.by_feature.map((f) => (
                <tr key={f.feature}>
                  <td className="py-2">{featureLabels[f.feature] ?? f.feature}</td>
                  <td className="py-2 text-right tabular-nums">{f.jobs}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{f.failed}</td>
                </tr>
              ))}
              {s.by_feature.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-3 text-muted">No data yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">Failure reasons</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-subtle">
              <tr>
                <th scope="col" className="py-2 font-medium">Reason</th>
                <th scope="col" className="py-2 text-right font-medium">Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {s.by_error.map((e) => (
                <tr key={e.error_code ?? "unknown"}>
                  <td className="py-2">
                    {jobErrorLabels[e.error_code ?? ""] ?? e.error_code ?? "Unknown"}{" "}
                    <span className="font-mono text-xs text-subtle">{e.error_code}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{e.count}</td>
                </tr>
              ))}
              {s.by_error.length === 0 && (
                <tr>
                  <td colSpan={2} className="py-3 text-muted">No failures.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

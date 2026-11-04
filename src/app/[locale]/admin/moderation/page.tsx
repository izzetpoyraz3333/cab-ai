import type { Metadata } from "next";
import { Suspense } from "react";
import { Flag } from "lucide-react";
import { ReportActions, RestoreButton } from "@/components/admin/moderation-controls";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDateTime, relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { listHiddenContent, listOpenReports } from "@/lib/data/admin";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.moderationMeta, robots: { index: false } };
}

export default async function ModerationPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.moderationTitle} description={t.admin.moderationBody} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <ModerationBody />
      </Suspense>
    </>
  );
}

async function ModerationBody() {
  const [reports, hidden, { t, locale }] = await Promise.all([listOpenReports(), listHiddenContent(), getT()]);
  const a = t.admin;
  const c = t.community;
  return (
    <div className="space-y-8">
      <section aria-labelledby="open-reports">
        <h2 id="open-reports" className="mb-3 text-[15px] font-semibold">
          {a.openReports} <span className="text-subtle">({reports.length})</span>
        </h2>
        {reports.length === 0 ? (
          <EmptyState icon={Flag} title={a.noReports} description={a.moderationBody} />
        ) : (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="neutral">{a.targetTypes[r.target_type]}</Badge>
                      <Badge tone="danger">{(c.reasons as Record<string, string>)[r.reason] ?? r.reason}</Badge>
                      {r.report_count > 1 && <Badge tone="warning">{fmt(a.reportsCount, { n: r.report_count })}</Badge>}
                    </div>
                    <p className="mt-2 text-sm break-words">{r.preview ?? "—"}</p>
                    {r.details && <p className="mt-2 rounded-lg bg-bg-subtle p-3 text-xs text-muted">{r.details}</p>}
                    <p className="mt-2 text-xs text-subtle">
                      {r.author && <>{fmt(a.by, { who: `@${r.author}` })} · </>}
                      {fmt(a.reportedBy, { who: r.reporter ? `@${r.reporter}` : "—" })} · {relativeTime(r.created_at, locale)}
                    </p>
                  </div>
                  <ReportActions reportId={r.id} targetType={r.target_type} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="hidden-content">
        <h2 id="hidden-content" className="mb-3 text-[15px] font-semibold">
          {a.hiddenContent}
        </h2>
        {hidden.length === 0 ? (
          <p className="text-sm text-muted">{a.noHidden}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {hidden.map((h) => (
              <li key={`${h.target_type}-${h.id}`} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <Badge tone="neutral">{a.targetTypes[h.target_type]}</Badge>
                <span className="min-w-0 flex-1 truncate">{h.title}</span>
                <span className="text-xs text-subtle">
                  {h.author ? `@${h.author} · ` : ""}
                  {formatDateTime(h.hidden_at, locale)}
                </span>
                <RestoreButton targetType={h.target_type} targetId={h.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

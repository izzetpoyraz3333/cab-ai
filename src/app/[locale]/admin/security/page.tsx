import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { AdminRoster } from "@/components/admin/admin-roster";
import { PageHeader } from "@/components/ui/feedback";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { formatDateTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/session";
import { getSecurityOverview } from "@/lib/data/admin";
import { getConfigChecks } from "@/lib/security/config-checks";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.securityMeta, robots: { index: false } };
}

export default async function AdminSecurityPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.securityTitle} description={t.admin.securityBody} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <SecurityBody />
      </Suspense>
    </>
  );
}

async function SecurityBody() {
  const [actor, overview, { t, locale }] = await Promise.all([requireAdmin({ next: "/admin/security" }), getSecurityOverview(), getT()]);
  const a = t.admin;
  const checks = getConfigChecks(a);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">{a.adminsTitle}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-subtle">
          <Clock className="size-3.5" aria-hidden /> {a.stepUpNote}
        </p>
        <div className="mt-3">
          <AdminRoster admins={overview.admins} currentUserId={actor.id} />
        </div>
      </Card>
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">{a.checklist}</h2>
          <p className="mt-1 text-xs text-subtle">{a.checklistBody}</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-2">
                {c.ok ? <CheckCircle2 className="size-4 text-success" aria-label={a.ok} /> : <XCircle className="size-4 text-danger" aria-label={a.missing} />}
                {c.label}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="p-5 pb-3 text-[15px] font-semibold">{a.securityEvents}</h2>
          {overview.events.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted">{a.noSecurityEvents}</p>
          ) : (
            <ul className="divide-y divide-border">
              {overview.events.map((e) => {
                const details = (e.details ?? {}) as { ip?: string | null };
                return (
                  <li key={e.id} className="px-5 py-2.5 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-mono text-xs">{e.action}</span>
                      <span className="text-xs text-subtle">{formatDateTime(e.created_at, locale)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {e.actorEmail ?? "—"}
                      {details.ip ? ` · ${details.ip}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

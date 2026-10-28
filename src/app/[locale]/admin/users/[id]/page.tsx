import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { truncate } from "@/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Stat } from "@/components/admin/stat";
import { UserControls } from "@/components/admin/user-controls";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/session";
import { getPlansAndFeatures, getUserAdmin, getUserAuthInfo } from "@/lib/data/admin";
import { fmt } from "@/i18n";
import { formatDate, formatDateTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.userMeta };
}

export default async function AdminUserPage(props: PageProps<"/[locale]/admin/users/[id]">) {
  const { t } = await getT();
  return (
    <>
      <Link href="/admin/users" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.admin.back}
      </Link>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <UserBody params={props.params} />
      </Suspense>
    </>
  );
}

async function UserBody({ params }: Pick<PageProps<"/[locale]/admin/users/[id]">, "params">) {
  const { id } = await params;
  const [actor, detail, auth, { plans }, { t, locale }] = await Promise.all([
    requireAdmin({ next: `/admin/users/${id}` }),
    getUserAdmin(id),
    getUserAuthInfo(id),
    getPlansAndFeatures(),
    getT(),
  ]);
  const a = t.admin;
  if (!detail) notFound();
  const { profile } = detail;

  return (
    <>
      <PageHeader
        title={profile.display_name ?? profile.email ?? "User"}
        description={`${profile.email ?? a.noEmail} · ${fmt(a.joinedOn, { date: formatDate(profile.created_at, locale) })}`}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {detail.isAdmin && <Badge tone="accent">{a.administrator}</Badge>}
        {profile.is_suspended ? <Badge tone="danger">{a.suspended}</Badge> : <Badge tone="success">{a.active}</Badge>}
        {auth?.banned && <Badge tone="danger">{a.blockedBadge}</Badge>}
      </div>
      <Card className="mb-6 p-5">
        <UserControls
          userId={profile.id}
          planId={profile.plan_id}
          suspended={profile.is_suspended}
          banned={auth?.banned ?? false}
          plans={plans.map((p) => ({ id: p.id, name: (t.plans as Record<string, { name: string }>)[p.id]?.name ?? p.name }))}
          isSelf={actor.id === profile.id}
        />
        <p className="mt-3 text-xs text-subtle">{a.changesAudited}</p>
      </Card>
      {auth && (
        <Card className="mb-6 p-5">
          <h2 className="text-[15px] font-semibold">{a.authInfo}</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-subtle">{a.provider}</dt>
              <dd className="mt-1 capitalize">{auth.providers.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">{a.lastSignIn}</dt>
              <dd className="mt-1">{auth.lastSignInAt ? formatDateTime(auth.lastSignInAt, locale) : a.never}</dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">{a.emailConfirmed}</dt>
              <dd className="mt-1">{auth.emailConfirmedAt ? formatDate(auth.emailConfirmedAt, locale) : a.notConfirmed}</dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">2FA</dt>
              <dd className="mt-1">{auth.mfa ? <Badge tone="success">{a.mfaOn}</Badge> : <Badge tone="warning">{a.mfaOff}</Badge>}</dd>
            </div>
          </dl>
          <h3 className="mt-6 text-[13px] font-semibold">{a.sessionsTitle}</h3>
          {auth.sessions.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{a.noSessions}</p>
          ) : (
            <ul className="mt-2 divide-y divide-border text-sm">
              {auth.sessions.map((s) => (
                <li key={s.created_at + s.last_seen_at} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                  <span className="min-w-0 truncate text-muted" title={s.user_agent ?? undefined}>
                    {s.ip ?? "—"} · {truncate(s.user_agent ?? "—", 60)}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-subtle">
                    {s.aal === "aal2" && <Badge tone="success">2FA</Badge>}
                    {formatDateTime(s.last_seen_at, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label={a.creditsMonth} value={detail.creditsUsed} />
        <Stat label={a.brands} value={detail.counts.brands} />
        <Stat label={a.projects} value={detail.counts.projects} />
        <Stat label={a.savedAssets} value={detail.counts.assets} />
      </div>
      <Card>
        <h2 className="p-5 pb-3 text-[15px] font-semibold">{a.recentGenerations}</h2>
        {detail.jobs.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">{a.noUserGenerations}</p>
        ) : (
          <ul className="divide-y divide-border">
            {detail.jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                <span>{(t.features as Record<string, string>)[j.feature] ?? j.feature}</span>
                {j.status === "failed" ? (
                  <Badge tone="danger">{(t.jobErrors as Record<string, string>)[j.error_code ?? ""] ?? a.failed}</Badge>
                ) : (
                  <Badge tone={j.status === "succeeded" ? "success" : "info"}>{j.status === "succeeded" ? t.history.succeeded : t.history.running}</Badge>
                )}
                <span className="text-xs text-subtle">{formatDateTime(j.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-border px-5 py-3 text-xs text-subtle">
          {a.privateNote}
        </p>
      </Card>
    </>
  );
}

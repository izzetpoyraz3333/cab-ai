import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Stat } from "@/components/admin/stat";
import { UserControls } from "@/components/admin/user-controls";
import { featureLabels, jobErrorLabels } from "@/components/dashboard/labels";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/session";
import { getPlansAndFeatures, getUserAdmin } from "@/lib/data/admin";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "User · Admin" };

export default function AdminUserPage(props: PageProps<"/admin/users/[id]">) {
  return (
    <>
      <Link href="/admin/users" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Users
      </Link>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <UserBody params={props.params} />
      </Suspense>
    </>
  );
}

async function UserBody({ params }: Pick<PageProps<"/admin/users/[id]">, "params">) {
  const { id } = await params;
  const [actor, detail, { plans }] = await Promise.all([requireAdmin(), getUserAdmin(id), getPlansAndFeatures()]);
  if (!detail) notFound();
  const { profile } = detail;

  return (
    <>
      <PageHeader
        title={profile.display_name ?? profile.email ?? "User"}
        description={`${profile.email ?? "No email"} · joined ${formatDate(profile.created_at)}`}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {detail.isAdmin && <Badge tone="accent">Administrator</Badge>}
        {profile.is_suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}
      </div>
      <Card className="mb-6 p-5">
        <UserControls
          userId={profile.id}
          planId={profile.plan_id}
          suspended={profile.is_suspended}
          plans={plans.map((p) => ({ id: p.id, name: p.name }))}
          isSelf={actor.id === profile.id}
        />
        <p className="mt-3 text-xs text-subtle">Changes are recorded in the audit log.</p>
      </Card>
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Credits this month" value={detail.creditsUsed} />
        <Stat label="Brands" value={detail.counts.brands} />
        <Stat label="Projects" value={detail.counts.projects} />
        <Stat label="Saved assets" value={detail.counts.assets} />
      </div>
      <Card>
        <h2 className="p-5 pb-3 text-[15px] font-semibold">Recent generations</h2>
        {detail.jobs.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">No generations.</p>
        ) : (
          <ul className="divide-y divide-border">
            {detail.jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                <span>{featureLabels[j.feature] ?? j.feature}</span>
                {j.status === "failed" ? (
                  <Badge tone="danger">{jobErrorLabels[j.error_code ?? ""] ?? "Failed"}</Badge>
                ) : (
                  <Badge tone={j.status === "succeeded" ? "success" : "info"}>{j.status}</Badge>
                )}
                <span className="text-xs text-subtle">{formatDateTime(j.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-border px-5 py-3 text-xs text-subtle">
          Generated content and brand details are private to the user and not shown here.
        </p>
      </Card>
    </>
  );
}

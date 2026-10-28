import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { Stat } from "@/components/admin/stat";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { getProjectStatsAdmin } from "@/lib/data/admin";
import { formatDate } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.projectsMeta };
}

export default async function AdminProjectsPage(props: PageProps<"/[locale]/admin/projects">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.admin.eyebrow}
        title={t.admin.projects}
        description={t.admin.projectsBody}
      />
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <ProjectsBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function ProjectsBody({ searchParams }: Pick<PageProps<"/[locale]/admin/projects">, "searchParams">) {
  const { page } = await searchParams;
  const [r, { t, locale }] = await Promise.all([getProjectStatsAdmin({ page: typeof page === "string" ? page : undefined }), getT()]);
  const a = t.admin;
  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={a.totalProjects} value={r.total} />
        <Stat label={a.active} value={r.active} />
        <Stat label={a.archived} value={r.archived} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">{a.projectsCaption}</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{a.owner}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.type}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.status}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.created}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.lastUpdate}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {r.items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${p.user_id}`} className="hover:text-accent-text">
                    {p.ownerEmail ?? p.user_id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-4 py-3">{t.options.projectTypes[p.project_type]}</td>
                <td className="px-4 py-3">
                  <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status === "active" ? a.active : a.archived}</Badge>
                </td>
                <td className="px-4 py-3 text-muted">{formatDate(p.created_at, locale)}</td>
                <td className="px-4 py-3 text-muted">{formatDate(p.updated_at, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={r.page} pageCount={r.pageCount} basePath="/admin/projects" />
    </>
  );
}

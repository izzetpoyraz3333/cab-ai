import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Stat } from "@/components/admin/stat";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { labelFor, projectTypes } from "@/config/options";
import { getProjectStatsAdmin } from "@/lib/data/admin";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Projects · Admin" };

export default function AdminProjectsPage(props: PageProps<"/admin/projects">) {
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Projects"
        description="Project metadata across all accounts. Titles and descriptions are user content and intentionally hidden."
      />
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <ProjectsBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function ProjectsBody({ searchParams }: Pick<PageProps<"/admin/projects">, "searchParams">) {
  const { page } = await searchParams;
  const r = await getProjectStatsAdmin({ page: typeof page === "string" ? page : undefined });
  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Total projects" value={r.total} />
        <Stat label="Active" value={r.active} />
        <Stat label="Archived" value={r.archived} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Projects, newest first</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Owner</th>
              <th scope="col" className="px-4 py-3 font-medium">Type</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Created</th>
              <th scope="col" className="px-4 py-3 font-medium">Last update</th>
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
                <td className="px-4 py-3">{labelFor(projectTypes, p.project_type)}</td>
                <td className="px-4 py-3">
                  <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
                </td>
                <td className="px-4 py-3 text-muted">{formatDate(p.created_at)}</td>
                <td className="px-4 py-3 text-muted">{formatDate(p.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={r.page} pageCount={r.pageCount} basePath="/admin/projects" />
    </>
  );
}

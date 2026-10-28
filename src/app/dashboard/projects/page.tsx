import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Archive, FolderKanban, SearchX } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { ProjectDialog } from "@/components/projects/project-dialog";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { labelFor, projectTypes } from "@/config/options";
import { getPickerOptions, listProjects } from "@/lib/data/workspace";
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage(props: PageProps<"/dashboard/projects">) {
  return (
    <>
      <PageHeader
        title="Projects"
        description="Group generations by client, launch or theme. Archive finished work to keep this list focused."
        actions={
          <Suspense fallback={<Skeleton className="h-10 w-36 rounded-lg" />}>
            <NewProjectButton />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <FilterBar
          placeholder="Search projects"
          selects={[
            {
              name: "status",
              label: "Status",
              options: [
                { value: "", label: "Active" },
                { value: "archived", label: "Archived" },
              ],
            },
          ]}
        />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <ProjectGrid searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function NewProjectButton() {
  const { brands } = await getPickerOptions();
  return <ProjectDialog brands={brands} openFromQuery />;
}

async function ProjectGrid({ searchParams }: Pick<PageProps<"/dashboard/projects">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const result = await listProjects({ status: str("status"), q: str("q"), page: str("page") });

  if (result.items.length === 0) {
    if (str("q")) return <EmptyState icon={SearchX} title="No matching projects" description="Try a different search." />;
    return result.status === "archived" ? (
      <EmptyState icon={Archive} title="No archived projects" description="Projects you archive appear here and can be restored at any time." />
    ) : (
      <EmptyState
        icon={FolderKanban}
        title="No projects yet"
        description="Create a project for a client or launch, then save campaigns and prompts into it."
        action={{ label: "Create a project", href: "/dashboard/projects?new=1" }}
      />
    );
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.items.map((p) => (
          <li key={p.id}>
            <Link
              href={`/dashboard/projects/${p.id}`}
              className="flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-raised"
            >
              <div className="flex items-center justify-between">
                <Badge tone="neutral">{labelFor(projectTypes, p.project_type)}</Badge>
                {p.status === "archived" && <Badge tone="warning">Archived</Badge>}
              </div>
              <h2 className="mt-3 font-semibold">{p.title}</h2>
              {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>}
              <p className="mt-auto pt-4 text-xs text-subtle">
                {p.brands?.name ? `${p.brands.name} · ` : ""}Updated {relativeTime(p.updated_at)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/dashboard/projects" params={{ q: str("q"), status: str("status") }} />
    </>
  );
}

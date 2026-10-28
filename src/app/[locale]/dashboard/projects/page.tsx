import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { Archive, FolderKanban, SearchX } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { ProjectDialog } from "@/components/projects/project-dialog";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { getPickerOptions, listProjects } from "@/lib/data/workspace";
import { fmt } from "@/i18n";
import { relativeTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.projects.metaTitle };
}

export default async function ProjectsPage(props: PageProps<"/[locale]/dashboard/projects">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.projects.title}
        description={t.projects.description}
        actions={
          <Suspense fallback={<Skeleton className="h-10 w-36 rounded-lg" />}>
            <NewProjectButton />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <FilterBar
          placeholder={t.projects.search}
          selects={[
            {
              name: "status",
              label: t.projects.status,
              options: [
                { value: "", label: t.projects.active },
                { value: "archived", label: t.projects.archived },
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

async function ProjectGrid({ searchParams }: Pick<PageProps<"/[locale]/dashboard/projects">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const [result, { t, locale }] = await Promise.all([listProjects({ status: str("status"), q: str("q"), page: str("page") }), getT()]);
  const p = t.projects;

  if (result.items.length === 0) {
    if (str("q")) return <EmptyState icon={SearchX} title={p.noMatches} description={p.noMatchesBody} />;
    return result.status === "archived" ? (
      <EmptyState icon={Archive} title={p.noArchived} description={p.noArchivedBody} />
    ) : (
      <EmptyState
        icon={FolderKanban}
        title={p.emptyTitle}
        description={p.emptyBody}
        action={{ label: p.emptyAction, href: "/dashboard/projects?new=1" }}
      />
    );
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.items.map((item) => (
          <li key={item.id}>
            <Link
              href={`/dashboard/projects/${item.id}`}
              className="flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-raised"
            >
              <div className="flex items-center justify-between">
                <Badge tone="neutral">{t.options.projectTypes[item.project_type]}</Badge>
                {item.status === "archived" && <Badge tone="warning">{p.archived}</Badge>}
              </div>
              <h2 className="mt-3 font-semibold">{item.title}</h2>
              {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{item.description}</p>}
              <p className="mt-auto pt-4 text-xs text-subtle">
                {item.brands?.name ? `${item.brands.name} · ` : ""}
                {fmt(p.updated, { when: relativeTime(item.updated_at, locale) })}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/dashboard/projects" params={{ q: str("q"), status: str("status") }} />
    </>
  );
}

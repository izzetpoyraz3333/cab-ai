import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Inbox } from "lucide-react";
import { AssetGrid } from "@/components/dashboard/asset-grid";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { ProjectActions } from "@/components/projects/project-actions";
import { ProjectDialog } from "@/components/projects/project-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Alert, Badge, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getPickerOptions, getProject, listAssets } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.projects.detailMeta };
}

export default async function ProjectPage(props: PageProps<"/[locale]/dashboard/projects/[id]">) {
  const { t } = await getT();
  return (
    <>
      <Link href="/dashboard/projects" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.projects.back}
      </Link>
      <Suspense fallback={<Skeleton className="mb-8 h-20 rounded-xl" />}>
        <ProjectHeader params={props.params} />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <ProjectAssets params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function ProjectHeader({ params }: Pick<PageProps<"/[locale]/dashboard/projects/[id]">, "params">) {
  const { id } = await params;
  const [project, options, { t }] = await Promise.all([getProject(id), getPickerOptions(), getT()]);
  if (!project) notFound();
  const archived = project.status === "archived";
  return (
    <>
      <PageHeader
        title={project.title}
        description={project.description ?? undefined}
        actions={
          <>
            <ProjectDialog brands={options.brands} project={project} />
            <ProjectActions projectId={project.id} archived={archived} />
          </>
        }
      />
      <div className="-mt-4 mb-6 flex flex-wrap gap-2">
        <Badge tone="neutral">{t.options.projectTypes[project.project_type]}</Badge>
        {project.brands && <Badge tone="accent">{project.brands.name}</Badge>}
      </div>
      {archived && (
        <Alert tone="warning" className="mb-6">
          <Inbox />
          <p>{t.projects.archivedNotice}</p>
        </Alert>
      )}
    </>
  );
}

async function ProjectAssets({ params, searchParams }: Pick<PageProps<"/[locale]/dashboard/projects/[id]">, "params" | "searchParams">) {
  const [{ id }, { page }] = await Promise.all([params, searchParams]);
  const [result, { t }] = await Promise.all([listAssets({ project: id, page: typeof page === "string" ? page : undefined }), getT()]);
  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title={t.projects.emptyProjectTitle}
        description={t.projects.emptyProjectBody}
      >
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link href="/dashboard/create">{t.projects.createCampaign}</Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/dashboard/library">{t.projects.openLibrary}</Link>
          </Button>
        </div>
      </EmptyState>
    );
  }
  return (
    <>
      <h2 className="mb-3 text-sm font-medium text-muted">{fmt(t.projects.items, { n: result.total })}</h2>
      <AssetGrid assets={result.items} />
      <Pagination page={result.page} pageCount={result.pageCount} basePath={`/dashboard/projects/${id}`} />
    </>
  );
}

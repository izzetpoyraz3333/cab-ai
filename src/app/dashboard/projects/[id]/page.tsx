import type { Metadata } from "next";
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
import { labelFor, projectTypes } from "@/config/options";
import { getPickerOptions, getProject, listAssets } from "@/lib/data/workspace";

export const metadata: Metadata = { title: "Project" };

export default function ProjectPage(props: PageProps<"/dashboard/projects/[id]">) {
  return (
    <>
      <Link href="/dashboard/projects" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Projects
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

async function ProjectHeader({ params }: Pick<PageProps<"/dashboard/projects/[id]">, "params">) {
  const { id } = await params;
  const [project, options] = await Promise.all([getProject(id), getPickerOptions()]);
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
        <Badge tone="neutral">{labelFor(projectTypes, project.project_type)}</Badge>
        {project.brands && <Badge tone="accent">{project.brands.name}</Badge>}
      </div>
      {archived && (
        <Alert tone="warning" className="mb-6">
          <Inbox />
          <p>This project is archived. Restore it to save new content into it.</p>
        </Alert>
      )}
    </>
  );
}

async function ProjectAssets({ params, searchParams }: Pick<PageProps<"/dashboard/projects/[id]">, "params" | "searchParams">) {
  const [{ id }, { page }] = await Promise.all([params, searchParams]);
  const result = await listAssets({ project: id, page: typeof page === "string" ? page : undefined });
  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="Nothing in this project yet"
        description="Open any library item and choose “Save to project”, or pick this project when generating."
      >
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link href="/dashboard/create">Create a campaign</Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/dashboard/library">Open library</Link>
          </Button>
        </div>
      </EmptyState>
    );
  }
  return (
    <>
      <h2 className="mb-3 text-sm font-medium text-muted">{result.total} items</h2>
      <AssetGrid assets={result.items} />
      <Pagination page={result.page} pageCount={result.pageCount} basePath={`/dashboard/projects/${id}`} />
    </>
  );
}

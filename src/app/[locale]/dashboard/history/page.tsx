import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { History } from "lucide-react";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { listMyJobs } from "@/lib/data/usage";
import { parsePage } from "@/lib/data/shared";
import { formatDateTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.history.metaTitle };
}

export default async function HistoryPage(props: PageProps<"/[locale]/dashboard/history">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.history.title}
        description={t.history.description}
      />
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <HistoryBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function HistoryBody({ searchParams }: Pick<PageProps<"/[locale]/dashboard/history">, "searchParams">) {
  const { page } = await searchParams;
  const [result, { t, locale }] = await Promise.all([listMyJobs(parsePage(page)), getT()]);
  const h = t.history;

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={History}
        title={h.emptyTitle}
        description={h.emptyBody}
        action={{ label: t.library.emptyAction, href: "/dashboard/create" }}
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">{h.caption}</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{h.tool}</th>
              <th scope="col" className="px-4 py-3 font-medium">{h.status}</th>
              <th scope="col" className="px-4 py-3 font-medium">{h.credits}</th>
              <th scope="col" className="px-4 py-3 font-medium">{h.model}</th>
              <th scope="col" className="px-4 py-3 font-medium">{h.when}</th>
              <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{h.result}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {result.items.map((job) => (
              <tr key={job.id} className="bg-bg-subtle/40">
                <td className="px-4 py-3">{(t.features as Record<string, string>)[job.feature] ?? job.feature}</td>
                <td className="px-4 py-3">
                  {job.status === "succeeded" && <Badge tone="success">{h.succeeded}</Badge>}
                  {job.status === "running" && <Badge tone="info">{h.running}</Badge>}
                  {job.status === "failed" && (
                    <Badge tone="danger" title={job.error_code ?? undefined}>
                      {(t.jobErrors as Record<string, string>)[job.error_code ?? ""] ?? h.failed}
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted">
                  {job.status === "failed" ? <span>0 <span className="text-xs">{h.refunded}</span></span> : job.usage_units}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-subtle">{job.model}</td>
                <td className="px-4 py-3 text-muted">{formatDateTime(job.created_at, locale)}</td>
                <td className="px-4 py-3 text-right">
                  {job.output_asset_id && (
                    <Link href={`/dashboard/library/${job.output_asset_id}`} className="text-accent-text hover:underline">
                      {h.open}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/dashboard/history" />
    </>
  );
}

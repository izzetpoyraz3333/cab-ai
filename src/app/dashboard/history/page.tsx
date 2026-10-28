import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { History } from "lucide-react";
import { featureLabels, jobErrorLabels } from "@/components/dashboard/labels";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { listMyJobs } from "@/lib/data/usage";
import { parsePage } from "@/lib/data/shared";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage(props: PageProps<"/dashboard/history">) {
  return (
    <>
      <PageHeader
        title="Generation history"
        description="Every AI request you've made, including failed ones. Failed requests are refunded automatically."
      />
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <HistoryBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function HistoryBody({ searchParams }: Pick<PageProps<"/dashboard/history">, "searchParams">) {
  const { page } = await searchParams;
  const result = await listMyJobs(parsePage(page));

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No generations yet"
        description="When you generate a campaign or prompt, the request appears here with its status and credit cost."
        action={{ label: "Create a campaign", href: "/dashboard/create" }}
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Generation requests, newest first</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Tool</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Credits</th>
              <th scope="col" className="px-4 py-3 font-medium">Model</th>
              <th scope="col" className="px-4 py-3 font-medium">When</th>
              <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Result</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {result.items.map((job) => (
              <tr key={job.id} className="bg-bg-subtle/40">
                <td className="px-4 py-3">{featureLabels[job.feature] ?? job.feature}</td>
                <td className="px-4 py-3">
                  {job.status === "succeeded" && <Badge tone="success">Succeeded</Badge>}
                  {job.status === "running" && <Badge tone="info">Running</Badge>}
                  {job.status === "failed" && (
                    <Badge tone="danger" title={job.error_code ?? undefined}>
                      {jobErrorLabels[job.error_code ?? ""] ?? "Failed"}
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted">
                  {job.status === "failed" ? <span title="Refunded">0 <span className="text-xs">(refunded)</span></span> : job.usage_units}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-subtle">{job.model}</td>
                <td className="px-4 py-3 text-muted">{formatDateTime(job.created_at)}</td>
                <td className="px-4 py-3 text-right">
                  {job.output_asset_id && (
                    <Link href={`/dashboard/library/${job.output_asset_id}`} className="text-accent-text hover:underline">
                      Open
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

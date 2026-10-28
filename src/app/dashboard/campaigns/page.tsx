import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Megaphone, Plus } from "lucide-react";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { campaignObjectives, labelFor, platforms } from "@/config/options";
import { listCampaigns } from "@/lib/data/workspace";
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Campaigns" };

export default function CampaignsPage(props: PageProps<"/dashboard/campaigns">) {
  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Each campaign keeps its brief and every version you've generated."
        actions={
          <Button asChild>
            <Link href="/dashboard/create">
              <Plus /> New campaign
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <CampaignList searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function CampaignList({ searchParams }: Pick<PageProps<"/dashboard/campaigns">, "searchParams">) {
  const { page } = await searchParams;
  const result = await listCampaigns({ page: typeof page === "string" ? page : undefined });

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title="No campaigns yet"
        description="Start with a short brief — objective, audience, product — and get a complete campaign back."
        action={{ label: "Create your first campaign", href: "/dashboard/create" }}
      />
    );
  }

  return (
    <>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {result.items.map((c) => (
          <li key={c.id}>
            <Link href={`/dashboard/campaigns/${c.id}`} className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-surface-hover sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.title}</p>
                <p className="mt-0.5 text-xs text-subtle">
                  {labelFor(campaignObjectives, c.objective)} · {labelFor(platforms, c.platform)}
                  {c.brands && ` · ${c.brands.name}`}
                  {c.projects && ` · ${c.projects.title}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {c.status === "draft" ? <Badge tone="warning">Not generated</Badge> : <Badge tone="success">Generated</Badge>}
                <span className="text-xs text-subtle">{relativeTime(c.updated_at)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/dashboard/campaigns" />
    </>
  );
}

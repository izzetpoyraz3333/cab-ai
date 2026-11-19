import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { Columns3, Megaphone, Plus } from "lucide-react";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { listCampaigns } from "@/lib/data/workspace";
import { relativeTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.campaigns.metaTitle };
}

export default async function CampaignsPage(props: PageProps<"/[locale]/dashboard/campaigns">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.campaigns.title}
        description={t.campaigns.description}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/dashboard/campaigns/board">
                <Columns3 /> {t.board.open}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/create">
                <Plus /> {t.campaigns.newCampaign}
              </Link>
            </Button>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <CampaignList searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function CampaignList({ searchParams }: Pick<PageProps<"/[locale]/dashboard/campaigns">, "searchParams">) {
  const { page } = await searchParams;
  const [result, { t, locale }] = await Promise.all([listCampaigns({ page: typeof page === "string" ? page : undefined }), getT()]);

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t.campaigns.emptyTitle}
        description={t.campaigns.emptyBody}
        action={{ label: t.campaigns.emptyAction, href: "/dashboard/create" }}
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
                  {(t.options.objectives as Record<string, string>)[c.objective] ?? c.objective} · {(t.options.platforms as Record<string, string>)[c.platform] ?? c.platform}
                  {c.brands && ` · ${c.brands.name}`}
                  {c.projects && ` · ${c.projects.title}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {c.status === "draft" ? <Badge tone="warning">{t.campaigns.notGenerated}</Badge> : <Badge tone="success">{t.campaigns.generated}</Badge>}
                <span className="text-xs text-subtle">{relativeTime(c.updated_at, locale)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/dashboard/campaigns" />
    </>
  );
}

import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, GitCompare, RefreshCw, Sparkles } from "lucide-react";
import { CampaignDeleteButton } from "@/components/campaigns/campaign-delete-button";
import { CampaignResult } from "@/components/campaigns/campaign-result";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Card } from "@/components/ui/surfaces";
import { getCampaign, getPickerOptions } from "@/lib/data/workspace";
import { formatDateTime } from "@/i18n/format";
import { campaignOutputSchema } from "@/lib/validation/campaign";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.campaigns.detailMeta };
}

export default async function CampaignPage(props: PageProps<"/[locale]/dashboard/campaigns/[id]">) {
  const { t } = await getT();
  return (
    <>
      <Link href="/dashboard/campaigns" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.campaigns.back}
      </Link>
      <Suspense fallback={<StudioSkeleton />}>
        <CampaignBody params={props.params} />
      </Suspense>
    </>
  );
}

async function CampaignBody({ params }: Pick<PageProps<"/[locale]/dashboard/campaigns/[id]">, "params">) {
  const { id } = await params;
  const [campaign, options, { t, locale }] = await Promise.all([getCampaign(id), getPickerOptions(), getT()]);
  if (!campaign) notFound();

  const [latest, ...older] = campaign.assets;
  const latestContent = latest ? campaignOutputSchema.safeParse(latest.content) : null;

  return (
    <>
      <PageHeader
        title={campaign.title}
        description={`${(t.options.objectives as Record<string, string>)[campaign.objective] ?? campaign.objective} · ${(t.options.platforms as Record<string, string>)[campaign.platform] ?? campaign.platform}${campaign.brands ? ` · ${campaign.brands.name}` : ""}`}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href={`/dashboard/create?campaign=${campaign.id}`}>
                <RefreshCw /> {t.campaigns.editRegenerate}
              </Link>
            </Button>
            <CampaignDeleteButton campaignId={campaign.id} />
          </>
        }
      />
      {!latest && (
        <EmptyState
          icon={Sparkles}
          title={t.campaigns.notGeneratedTitle}
          description={t.campaigns.notGeneratedBody}
          action={{ label: t.campaigns.generateNow, href: `/dashboard/create?campaign=${campaign.id}` }}
        />
      )}
      {latest && latestContent?.success && (
        <CampaignResult
          assetId={latest.id}
          title={latest.title}
          content={latestContent.data}
          isFavorite={latest.is_favorite}
          projectId={latest.project_id}
          projects={options.projects}
          afterDelete={`/dashboard/campaigns/${campaign.id}`}
          brand={campaign.brands ? { name: campaign.brands.name, colors: campaign.brands.brand_colors } : null}
        />
      )}
      {older.length > 0 && (
        <Card className="mt-8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">{t.campaigns.earlierVersions}</h2>
            <Button asChild size="sm" variant="secondary">
              <Link href={`/dashboard/campaigns/${campaign.id}/compare`}>
                <GitCompare /> {t.compare.open}
              </Link>
            </Button>
          </div>
          <ul className="mt-3 divide-y divide-border">
            {older.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/dashboard/library/${a.id}`} className="min-w-0 truncate text-sm hover:text-accent-text">
                  {a.title}
                </Link>
                <span className="flex shrink-0 items-center gap-2 text-xs text-subtle">
                  {a.is_favorite && <Badge tone="warning">{t.campaigns.favorite}</Badge>}
                  {formatDateTime(a.created_at, locale)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

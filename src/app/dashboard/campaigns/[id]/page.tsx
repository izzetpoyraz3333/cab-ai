import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, RefreshCw, Sparkles } from "lucide-react";
import { CampaignDeleteButton } from "@/components/campaigns/campaign-delete-button";
import { CampaignResult } from "@/components/campaigns/campaign-result";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Card } from "@/components/ui/surfaces";
import { campaignObjectives, labelFor, platforms } from "@/config/options";
import { getCampaign, getPickerOptions } from "@/lib/data/workspace";
import { formatDateTime } from "@/lib/utils";
import { campaignOutputSchema } from "@/lib/validation/campaign";

export const metadata: Metadata = { title: "Campaign" };

export default function CampaignPage(props: PageProps<"/dashboard/campaigns/[id]">) {
  return (
    <>
      <Link href="/dashboard/campaigns" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Campaigns
      </Link>
      <Suspense fallback={<StudioSkeleton />}>
        <CampaignBody params={props.params} />
      </Suspense>
    </>
  );
}

async function CampaignBody({ params }: Pick<PageProps<"/dashboard/campaigns/[id]">, "params">) {
  const { id } = await params;
  const [campaign, options] = await Promise.all([getCampaign(id), getPickerOptions()]);
  if (!campaign) notFound();

  const [latest, ...older] = campaign.assets;
  const latestContent = latest ? campaignOutputSchema.safeParse(latest.content) : null;

  return (
    <>
      <PageHeader
        title={campaign.title}
        description={`${labelFor(campaignObjectives, campaign.objective)} · ${labelFor(platforms, campaign.platform)}${campaign.brands ? ` · ${campaign.brands.name}` : ""}`}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href={`/dashboard/create?campaign=${campaign.id}`}>
                <RefreshCw /> Edit brief & regenerate
              </Link>
            </Button>
            <CampaignDeleteButton campaignId={campaign.id} />
          </>
        }
      />
      {!latest && (
        <EmptyState
          icon={Sparkles}
          title="This campaign hasn't been generated yet"
          description="The last attempt didn't finish (your credits were refunded). Open the brief to try again."
          action={{ label: "Generate now", href: `/dashboard/create?campaign=${campaign.id}` }}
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
        />
      )}
      {older.length > 0 && (
        <Card className="mt-8 p-5">
          <h2 className="text-[15px] font-semibold">Earlier versions</h2>
          <ul className="mt-3 divide-y divide-border">
            {older.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/dashboard/library/${a.id}`} className="min-w-0 truncate text-sm hover:text-accent-text">
                  {a.title}
                </Link>
                <span className="flex shrink-0 items-center gap-2 text-xs text-subtle">
                  {a.is_favorite && <Badge tone="warning">Favorite</Badge>}
                  {formatDateTime(a.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

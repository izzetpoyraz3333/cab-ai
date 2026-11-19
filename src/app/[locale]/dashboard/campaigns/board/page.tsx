import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { List, Megaphone } from "lucide-react";
import { CampaignBoard } from "@/components/campaigns/campaign-board";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { listBoardCampaigns } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.board.meta };
}

export default async function BoardPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.board.title}
        description={t.board.description}
        actions={
          <Button asChild variant="secondary">
            <Link href="/dashboard/campaigns">
              <List /> {t.board.listView}
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  const [campaigns, { t }] = await Promise.all([listBoardCampaigns(), getT()]);
  if (campaigns.length === 0) {
    return <EmptyState icon={Megaphone} title={t.campaigns.emptyTitle} description={t.campaigns.emptyBody} action={{ label: t.campaigns.newCampaign, href: "/dashboard/create" }} />;
  }
  return <CampaignBoard campaigns={campaigns} />;
}

import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AssetViewer } from "@/components/dashboard/asset-viewer";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { Badge } from "@/components/ui/surfaces";
import { getAsset, getPickerOptions } from "@/lib/data/workspace";
import { fmt } from "@/i18n";
import { formatDateTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.library.itemMeta };
}

export default async function AssetPage(props: PageProps<"/[locale]/dashboard/library/[id]">) {
  const { t } = await getT();
  return (
    <>
      <Link href="/dashboard/library" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.library.back}
      </Link>
      <Suspense fallback={<StudioSkeleton />}>
        <AssetBody params={props.params} />
      </Suspense>
    </>
  );
}

async function AssetBody({ params }: Pick<PageProps<"/[locale]/dashboard/library/[id]">, "params">) {
  const { id } = await params;
  const [asset, options, { t, locale }] = await Promise.all([getAsset(id), getPickerOptions(), getT()]);
  if (!asset) notFound();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span>{fmt(t.library.created, { date: formatDateTime(asset.created_at, locale) })}</span>
        {asset.model && <Badge tone="neutral">{asset.model}</Badge>}
        {asset.brands && <Badge tone="accent">{asset.brands.name}</Badge>}
        {asset.campaigns && (
          <Link href={`/dashboard/campaigns/${asset.campaigns.id}`} className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
            {fmt(t.library.campaignLink, { title: asset.campaigns.title })}
          </Link>
        )}
      </div>
      <AssetViewer asset={asset} projects={options.projects} />
    </>
  );
}

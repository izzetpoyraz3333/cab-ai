import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AssetViewer } from "@/components/dashboard/asset-viewer";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { Badge } from "@/components/ui/surfaces";
import { getAsset, getPickerOptions } from "@/lib/data/workspace";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Library item" };

export default function AssetPage(props: PageProps<"/dashboard/library/[id]">) {
  return (
    <>
      <Link href="/dashboard/library" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Library
      </Link>
      <Suspense fallback={<StudioSkeleton />}>
        <AssetBody params={props.params} />
      </Suspense>
    </>
  );
}

async function AssetBody({ params }: Pick<PageProps<"/dashboard/library/[id]">, "params">) {
  const { id } = await params;
  const [asset, options] = await Promise.all([getAsset(id), getPickerOptions()]);
  if (!asset) notFound();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span>Created {formatDateTime(asset.created_at)}</span>
        {asset.model && <Badge tone="neutral">{asset.model}</Badge>}
        {asset.brands && <Badge tone="accent">{asset.brands.name}</Badge>}
        {asset.campaigns && (
          <Link href={`/dashboard/campaigns/${asset.campaigns.id}`} className="text-accent-text hover:underline">
            Campaign: {asset.campaigns.title}
          </Link>
        )}
      </div>
      <AssetViewer asset={asset} projects={options.projects} />
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PostDesigner, type DesignerSource } from "@/components/designer/post-designer";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth/session";
import { getAsset, getBrand } from "@/lib/data/workspace";
import { campaignOutputSchema } from "@/lib/validation/campaign";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.designer.meta };
}

export default async function DesignerPage(props: PageProps<"/[locale]/dashboard/designer">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.designer.eyebrow} title={t.designer.title} description={t.designer.description} />
      <Suspense fallback={<StudioSkeleton />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

/** Opened from a campaign (?asset=…): its headlines, calls to action and brand colours fill the editor. */
async function Body({ searchParams }: Pick<PageProps<"/[locale]/dashboard/designer">, "searchParams">) {
  await requireUser();
  const { asset: assetId } = await searchParams;
  let source: DesignerSource | null = null;
  if (typeof assetId === "string") {
    const asset = await getAsset(assetId);
    const content = asset?.asset_type === "campaign" ? campaignOutputSchema.safeParse(asset.content) : null;
    if (asset && content?.success) {
      const brand = asset.brand_id ? await getBrand(asset.brand_id) : null;
      source = {
        title: asset.title,
        headlines: content.data.headlines,
        ctas: content.data.callsToAction,
        brandName: brand?.name ?? null,
        colors: brand?.brand_colors ?? [],
      };
    }
  }
  return <PostDesigner source={source} />;
}

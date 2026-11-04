import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandCheck } from "@/components/brand-check/brand-check";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { getT } from "@/i18n/server";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { getFeatureCost, getMyUsage } from "@/lib/data/usage";
import { getPickerOptions } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.brandCheck.metaTitle };
}

export default async function BrandCheckPage(props: PageProps<"/[locale]/dashboard/brand-check">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.brandCheck.eyebrow} title={t.brandCheck.title} description={t.brandCheck.description} />
      <Suspense fallback={<StudioSkeleton />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ searchParams }: Pick<PageProps<"/[locale]/dashboard/brand-check">, "searchParams">) {
  const { brand } = await searchParams;
  const [options, feature, usage] = await Promise.all([getPickerOptions(), getFeatureCost("brand_check"), getMyUsage()]);
  const initialBrand = typeof brand === "string" && options.brands.some((b) => b.id === brand) ? brand : undefined;
  return (
    <BrandCheck
      brands={options.brands}
      cost={feature?.enabled ? feature.credit_cost : null}
      remaining={usage?.remaining ?? null}
      configured={isTextAIConfigured() && Boolean(feature?.enabled)}
      initialBrand={initialBrand}
    />
  );
}

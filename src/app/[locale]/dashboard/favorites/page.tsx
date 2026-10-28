import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { AssetResults } from "@/components/dashboard/asset-results";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.favorites.metaTitle };
}

export default async function FavoritesPage(props: PageProps<"/[locale]/dashboard/favorites">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t.favorites.title} description={t.favorites.description} />
      <Suspense fallback={null}>
        <FilterBar placeholder={t.favorites.search} />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <AssetResults searchParams={props.searchParams} basePath="/dashboard/favorites" favorites />
      </Suspense>
    </>
  );
}

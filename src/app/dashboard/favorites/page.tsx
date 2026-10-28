import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { AssetResults } from "@/components/dashboard/asset-results";

export const metadata: Metadata = { title: "Favorites" };

export default function FavoritesPage(props: PageProps<"/dashboard/favorites">) {
  return (
    <>
      <PageHeader title="Favorites" description="Your starred results, ready to reuse." />
      <Suspense fallback={null}>
        <FilterBar placeholder="Search favorites" />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <AssetResults searchParams={props.searchParams} basePath="/dashboard/favorites" favorites />
      </Suspense>
    </>
  );
}

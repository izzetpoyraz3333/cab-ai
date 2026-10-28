import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { AssetResults } from "@/components/dashboard/asset-results";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.library.metaTitle };
}

export default async function LibraryPage(props: PageProps<"/[locale]/dashboard/library">) {
  const { t } = await getT();
  const l = t.library;
  const typeOptions = [
    { value: "", label: l.types.all },
    { value: "campaign", label: l.types.campaign },
    { value: "visual_prompt", label: l.types.visual_prompt },
    { value: "assistant_note", label: l.types.assistant_note },
  ];
  const sortOptions = [
    { value: "", label: l.sorts.newest },
    { value: "oldest", label: l.sorts.oldest },
    { value: "title", label: l.sorts.title },
  ];
  return (
    <>
      <PageHeader title={l.title} description={l.description} />
      <Suspense fallback={null}>
        <FilterBar
          placeholder={l.search}
          selects={[
            { name: "type", label: l.filterType, options: typeOptions },
            { name: "sort", label: l.sort, options: sortOptions },
          ]}
        />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <AssetResults searchParams={props.searchParams} basePath="/dashboard/library" />
      </Suspense>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { AssetResults } from "@/components/dashboard/asset-results";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Library" };

const typeOptions = [
  { value: "", label: "All types" },
  { value: "campaign", label: "Campaigns" },
  { value: "visual_prompt", label: "Image prompts" },
  { value: "assistant_note", label: "Assistant notes" },
];
const sortOptions = [
  { value: "", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
];

export default function LibraryPage(props: PageProps<"/dashboard/library">) {
  return (
    <>
      <PageHeader title="Library" description="Every generation is saved here automatically. Search, filter and reopen anything." />
      <Suspense fallback={null}>
        <FilterBar
          placeholder="Search titles and content"
          selects={[
            { name: "type", label: "Filter by type", options: typeOptions },
            { name: "sort", label: "Sort", options: sortOptions },
          ]}
        />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <AssetResults searchParams={props.searchParams} basePath="/dashboard/library" />
      </Suspense>
    </>
  );
}

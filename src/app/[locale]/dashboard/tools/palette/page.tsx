import type { Metadata } from "next";
import { Suspense } from "react";
import { PaletteTool } from "@/components/tools/palette-tool";
import { PageHeader } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { getPickerOptions } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.paletteTool.meta };
}

export default async function PalettePage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.paletteTool.eyebrow} title={t.paletteTool.title} description={t.paletteTool.description} />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  const { brands } = await getPickerOptions();
  return <PaletteTool brands={brands} />;
}

import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { ImageOff } from "lucide-react";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { VisualLab } from "@/components/visual-lab/visual-lab";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Card } from "@/components/ui/surfaces";
import { isImageAIConfigured, isTextAIConfigured } from "@/lib/ai/provider";
import { getFeatureCost, getMyUsage } from "@/lib/data/usage";
import { getPickerOptions, listAssets } from "@/lib/data/workspace";
import { relativeTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.visual.metaTitle };
}

export default async function VisualLabPage(props: PageProps<"/[locale]/dashboard/visual-lab">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.visual.eyebrow}
        title={t.visual.title}
        description={t.visual.description}
      />
      {!isImageAIConfigured() && (
        <Alert tone="info" className="mb-6">
          <ImageOff />
          <div>
            <p className="font-medium">{t.visual.modeTitle}</p>
            <p className="mt-0.5 text-muted">{t.visual.modeBody}</p>
          </div>
        </Alert>
      )}
      <Suspense fallback={<StudioSkeleton />}>
        <VisualBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function VisualBody({ searchParams }: Pick<PageProps<"/[locale]/dashboard/visual-lab">, "searchParams">) {
  const { brand, description } = await searchParams;
  const [options, feature, usage, history, { t, locale }] = await Promise.all([
    getPickerOptions(),
    getFeatureCost("visual_prompt"),
    getMyUsage(),
    listAssets({ type: "visual_prompt" }),
    getT(),
  ]);
  const brandId = typeof brand === "string" && options.brands.some((b) => b.id === brand) ? brand : undefined;

  return (
    <>
      <VisualLab
        brands={options.brands}
        projects={options.projects}
        cost={feature?.enabled ? feature.credit_cost : null}
        remaining={usage?.remaining ?? null}
        configured={isTextAIConfigured() && Boolean(feature?.enabled)}
        initial={{
          ...(brandId ? { brandId } : {}),
          ...(typeof description === "string" ? { description: description.slice(0, 1200) } : {}),
        }}
      />
      {history.items.length > 0 && (
        <section aria-labelledby="prompt-history" className="mt-12">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="prompt-history" className="text-[15px] font-semibold">
              {t.visual.historyTitle}
            </h2>
            <Link href="/dashboard/library?type=visual_prompt" className="text-xs text-accent-text hover:underline">
              {t.common.viewAll}
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {history.items.slice(0, 8).map((a) => (
              <Card key={a.id} className="p-4 transition-colors hover:border-border-strong">
                <Link href={`/dashboard/library/${a.id}`} className="block">
                  <p className="truncate text-sm font-medium">{a.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">{a.preview}</p>
                  <p className="mt-2 text-xs text-subtle">{relativeTime(a.created_at, locale)}</p>
                </Link>
              </Card>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

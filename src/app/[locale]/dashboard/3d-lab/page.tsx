import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Box } from "lucide-react";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { SceneLab } from "@/components/three-d/scene-lab";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Card } from "@/components/ui/surfaces";
import { relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { getFeatureCost, getMyUsage } from "@/lib/data/usage";
import { getPickerOptions, listAssets } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.scene.metaTitle };
}

export default async function SceneLabPage(props: PageProps<"/[locale]/dashboard/3d-lab">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.scene.eyebrow} title={t.scene.title} description={t.scene.description} />
      <Alert tone="info" className="mb-6">
        <Box />
        <div>
          <p className="font-medium">{t.scene.modeTitle}</p>
          <p className="mt-0.5 text-muted">{t.scene.modeBody}</p>
        </div>
      </Alert>
      <Suspense fallback={<StudioSkeleton />}>
        <SceneBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function SceneBody({ searchParams }: Pick<PageProps<"/[locale]/dashboard/3d-lab">, "searchParams">) {
  const { brand, description } = await searchParams;
  const [options, feature, usage, history, { t, locale }] = await Promise.all([
    getPickerOptions(),
    getFeatureCost("scene_3d"),
    getMyUsage(),
    listAssets({ type: "scene_3d" }),
    getT(),
  ]);
  const brandId = typeof brand === "string" && options.brands.some((b) => b.id === brand) ? brand : undefined;

  return (
    <>
      <SceneLab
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
        <section aria-labelledby="scene-history" className="mt-12">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="scene-history" className="text-[15px] font-semibold">
              {t.scene.historyTitle}
            </h2>
            <Link href="/dashboard/library?type=scene_3d" className="text-xs text-accent-text hover:underline">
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

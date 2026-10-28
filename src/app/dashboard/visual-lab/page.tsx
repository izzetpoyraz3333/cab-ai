import type { Metadata } from "next";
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
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Visual Lab" };

export default function VisualLabPage(props: PageProps<"/dashboard/visual-lab">) {
  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="Visual Lab"
        description="Build detailed, art-directed prompts for image generators — composition, lighting, style and mood."
      />
      {!isImageAIConfigured() && (
        <Alert tone="info" className="mb-6">
          <ImageOff />
          <div>
            <p className="font-medium">Prompt builder mode</p>
            <p className="mt-0.5 text-muted">
              Direct image rendering isn&apos;t connected to an image provider yet, so the Visual Lab produces prompts
              rather than images. Copy a prompt into the image tool you use. Administrators: see the README section
              “Image generation”.
            </p>
          </div>
        </Alert>
      )}
      <Suspense fallback={<StudioSkeleton />}>
        <VisualBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function VisualBody({ searchParams }: Pick<PageProps<"/dashboard/visual-lab">, "searchParams">) {
  const { brand, description } = await searchParams;
  const [options, feature, usage, history] = await Promise.all([
    getPickerOptions(),
    getFeatureCost("visual_prompt"),
    getMyUsage(),
    listAssets({ type: "visual_prompt" }),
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
              Prompt history
            </h2>
            <Link href="/dashboard/library?type=visual_prompt" className="text-xs text-accent-text hover:underline">
              View all
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {history.items.slice(0, 8).map((a) => (
              <Card key={a.id} className="p-4 transition-colors hover:border-border-strong">
                <Link href={`/dashboard/library/${a.id}`} className="block">
                  <p className="truncate text-sm font-medium">{a.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">{a.preview}</p>
                  <p className="mt-2 text-xs text-subtle">{relativeTime(a.created_at)}</p>
                </Link>
              </Card>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { CampaignStudio } from "@/components/campaigns/campaign-studio";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { getFeatureCost, getMyUsage } from "@/lib/data/usage";
import { getCampaign, getPickerOptions } from "@/lib/data/workspace";
import { campaignInputSchema, type CampaignFormValues } from "@/lib/validation/campaign";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.studio.metaTitle };
}

export default async function CreatePage(props: PageProps<"/[locale]/dashboard/create">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.studio.eyebrow}
        title={t.studio.title}
        description={t.studio.description}
      />
      <Suspense fallback={<StudioSkeleton />}>
        <CreateBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const PREFILL_KEYS = ["name", "product", "audience", "message", "objective", "platform", "tone", "brand"] as const;

async function CreateBody({ searchParams }: Pick<PageProps<"/[locale]/dashboard/create">, "searchParams">) {
  const params = await searchParams;
  const campaignParam = typeof params.campaign === "string" ? params.campaign : undefined;

  const [options, feature, usage, existing] = await Promise.all([
    getPickerOptions(),
    getFeatureCost("campaign"),
    getMyUsage(),
    campaignParam ? getCampaign(campaignParam) : null,
  ]);

  let initial: Partial<CampaignFormValues> | undefined;
  if (existing) {
    // Re-validate the stored brief; anything that no longer fits the schema is dropped.
    const parsed = campaignInputSchema.partial().safeParse(existing.input_data);
    if (parsed.success) initial = { ...parsed.data, brandId: parsed.data.brandId ?? "", projectId: parsed.data.projectId ?? "" };
  } else {
    // Prefill from links (e.g. the assistant's drafted brief). Each value must pass its field schema.
    const draft: Partial<CampaignFormValues> = {};
    for (const key of PREFILL_KEYS) {
      const value = params[key];
      if (typeof value !== "string") continue;
      if (key === "brand") {
        if (options.brands.some((b) => b.id === value)) draft.brandId = value;
        continue;
      }
      const field = campaignInputSchema.shape[key].safeParse(value.slice(0, 600));
      if (field.success) Object.assign(draft, { [key]: field.data });
    }
    if (Object.keys(draft).length > 0) initial = draft;
  }

  return (
    <CampaignStudio
      brands={options.brands}
      projects={options.projects}
      cost={feature?.enabled ? feature.credit_cost : null}
      remaining={usage?.remaining ?? null}
      configured={isTextAIConfigured() && Boolean(feature?.enabled)}
      initial={initial}
      campaignId={existing?.id}
    />
  );
}

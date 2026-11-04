import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, GitCompare } from "lucide-react";
import { DiffText } from "@/components/campaigns/diff-view";
import { StudioSkeleton } from "@/components/dashboard/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form-controls";
import { Badge, Card } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDateTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getCampaign } from "@/lib/data/workspace";
import { similarity, wordDiff } from "@/lib/diff";
import { campaignOutputSchema, type CampaignOutput } from "@/lib/validation/campaign";

type Props = PageProps<"/[locale]/dashboard/campaigns/[id]/compare">;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.compare.meta };
}

export default async function ComparePage(props: Props) {
  const { t } = await getT();
  return (
    <>
      <Suspense fallback={null}>
        <BackLink params={props.params} label={t.compare.back} />
      </Suspense>
      <Suspense fallback={<StudioSkeleton />}>
        <CompareBody params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function BackLink({ params, label }: Pick<Props, "params"> & { label: string }) {
  const { id } = await params;
  return (
    <Link href={`/dashboard/campaigns/${id}`} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </Link>
  );
}

const SECTION_KEYS = ["concept", "summary", "headlines", "primaryText", "ctas"] as const;

function sectionItems(c: CampaignOutput): Record<(typeof SECTION_KEYS)[number], string[]> {
  return {
    concept: [`${c.concept.name}\n${c.concept.description}`],
    summary: [c.summary],
    headlines: c.headlines,
    primaryText: c.primaryTexts,
    ctas: c.callsToAction,
  };
}

async function CompareBody({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ id }, query, { t, locale }] = await Promise.all([params, searchParams, getT()]);
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  const k = t.compare;
  const versions = campaign.assets.flatMap((a) => {
    const parsed = campaignOutputSchema.safeParse(a.content);
    return parsed.success ? [{ id: a.id, created_at: a.created_at, content: parsed.data }] : [];
  });

  if (versions.length < 2) {
    return (
      <>
        <PageHeader title={k.title} description={campaign.title} />
        <EmptyState icon={GitCompare} title={k.needTwo} description={k.needTwoBody} action={{ label: k.regenerate, href: `/dashboard/create?campaign=${campaign.id}` }} />
      </>
    );
  }

  const pick = (v: unknown, fallback: string) => (typeof v === "string" && versions.some((x) => x.id === v) ? v : fallback);
  const beforeId = pick(query.a, versions[1].id);
  const afterId = pick(query.b, versions[0].id);
  const before = versions.find((v) => v.id === beforeId) ?? versions[1];
  const after = versions.find((v) => v.id === afterId) ?? versions[0];
  const label = (createdAt: string, i: number) => `${fmt(k.version, { n: versions.length - i })} · ${formatDateTime(createdAt, locale)}`;
  const titles = { concept: t.campaignResult.concept, summary: k.summary, headlines: t.campaignResult.headlines, primaryText: t.campaignResult.primaryText, ctas: t.campaignResult.ctas };

  const a = sectionItems(before.content);
  const b = sectionItems(after.content);
  const pairs = SECTION_KEYS.map((key) => ({
    key,
    rows: Array.from({ length: Math.max(a[key].length, b[key].length) }, (_, j) => wordDiff(a[key][j] ?? "", b[key][j] ?? "")),
  }));
  const score = similarity(pairs.flatMap((p) => p.rows.flat()));

  return (
    <>
      <PageHeader title={k.title} description={campaign.title} />
      <Card className="mb-6 p-5">
        <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]" method="get">
          {(["a", "b"] as const).map((name) => (
            <Field key={name} label={name === "a" ? k.before : k.after} htmlFor={`version-${name}`}>
              <Select id={`version-${name}`} name={name} defaultValue={name === "a" ? before.id : after.id}>
                {versions.map((v, i) => (
                  <option key={v.id} value={v.id}>
                    {label(v.created_at, i)}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
          <Button type="submit" variant="secondary">
            <GitCompare /> {k.compare}
          </Button>
        </form>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
          <Badge tone={score > 70 ? "info" : "warning"}>{fmt(k.similarity, { n: score })}</Badge>
          <del className="rounded-sm bg-danger-soft px-1 text-danger">{k.removed}</del>
          <ins className="rounded-sm bg-success-soft px-1 text-success no-underline">{k.added}</ins>
        </p>
      </Card>

      <div className="space-y-5">
        {pairs.map((p) => (
          <Card key={p.key} className="p-5">
            <h2 className="text-xs font-medium tracking-wide text-subtle uppercase">{titles[p.key]}</h2>
            <div className="mt-3 space-y-3">
              {p.rows.map((row, i) => (
                <div key={i} className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg bg-bg-subtle p-3">
                    <p className="sr-only">{k.before}</p>
                    <DiffText parts={row} side="before" />
                  </div>
                  <div className="rounded-lg bg-bg-subtle p-3">
                    <p className="sr-only">{k.after}</p>
                    <DiffText parts={row} side="after" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

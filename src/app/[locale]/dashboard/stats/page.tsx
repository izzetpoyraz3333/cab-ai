import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, Heart, MessageCircle } from "lucide-react";
import { BarList, ColumnChart } from "@/components/dashboard/stats-charts";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { intlLocale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getMyStats } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.stats.meta };
}

export default async function StatsPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t.stats.title} description={t.stats.description} />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  const [s, { t, locale }] = await Promise.all([getMyStats(), getT()]);
  const k = t.stats;
  if (s.totals.assets === 0 && s.community.posts === 0) {
    return <EmptyState icon={BarChart3} title={k.emptyTitle} description={k.emptyBody} action={{ label: t.campaigns.newCampaign, href: "/dashboard/create" }} />;
  }
  const monthName = new Intl.DateTimeFormat(intlLocale[locale], { month: "short" });
  const tiles = [
    [k.generations, formatNumber(s.totals.assets, locale)],
    [k.creditsUsed, formatNumber(s.totals.credits, locale)],
    [k.creditsThisMonth, formatNumber(s.totals.creditsThisMonth, locale)],
    [k.successRate, s.totals.successRate === null ? "—" : `${s.totals.successRate}%`],
    [k.likes, formatNumber(s.community.likes, locale)],
    [k.comments, formatNumber(s.community.comments, locale)],
    [k.followers, formatNumber(s.community.followers, locale)],
    [k.shared, formatNumber(s.community.posts + s.community.prompts, locale)],
  ] as const;

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-5">
            <dt className="text-xs text-subtle">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-6 text-[15px] font-semibold">{k.perMonth}</h2>
          <ColumnChart
            caption={k.perMonth}
            valueLabel={k.generationsUnit}
            bars={s.months.map((m) => {
              const label = monthName.format(new Date(`${m.month}-01T00:00:00Z`));
              return { label, value: m.count, title: fmt(k.monthTooltip, { month: label, n: m.count }) };
            })}
          />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 text-[15px] font-semibold">{k.byType}</h2>
          {s.byType.length === 0 ? (
            <p className="text-sm text-muted">{k.noGenerations}</p>
          ) : (
            <BarList caption={k.byType} rows={s.byType.map((r) => ({ label: t.assetTypes[r.type], value: r.count }))} />
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-[15px] font-semibold">{k.topPosts}</h2>
        {s.topPosts.length === 0 ? (
          <p className="text-sm text-muted">
            {k.noPosts}{" "}
            <Link href="/dashboard/library" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
              {k.shareSomething}
            </Link>
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {s.topPosts.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="w-5 font-mono text-xs text-subtle">{i + 1}</span>
                <Link href={`/community/posts/${p.id}`} className="min-w-0 flex-1 truncate text-sm hover:text-accent-text">
                  {p.title}
                </Link>
                <span className="flex items-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1" aria-label={fmt(t.community.likeCount, { n: p.like_count })}>
                    <Heart className="size-3.5" aria-hidden /> {p.like_count}
                  </span>
                  <span className="flex items-center gap-1" aria-label={fmt(t.community.commentCount, { n: p.comment_count })}>
                    <MessageCircle className="size-3.5" aria-hidden /> {p.comment_count}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

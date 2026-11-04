import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Trophy } from "lucide-react";
import { ChallengeForm, DeleteChallengeButton } from "@/components/admin/challenge-controls";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { listChallengesForAdmin } from "@/lib/data/admin";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.challenges.meta, robots: { index: false } };
}

export default async function AdminChallengesPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.challenges.title} description={t.admin.challenges.body} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  const [rows, { t, locale }] = await Promise.all([listChallengesForAdmin(), getT()]);
  const a = t.admin.challenges;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-8">
      <ChallengeForm today={today} />
      {rows.length === 0 ? (
        <EmptyState icon={Trophy} title={t.challenges.emptyTitle} description={a.body} />
      ) : (
        <Card className="divide-y divide-border">
          {rows.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <Link href={`/community/challenges/${c.id}`} className="font-medium hover:text-accent-text">
                  {locale === "tr" ? c.title_tr : c.title_en}
                </Link>
                <p className="mt-0.5 text-xs text-subtle">
                  {formatDate(c.starts_at, locale)} – {formatDate(c.ends_at, locale)} · {fmt(t.challenges.entries, { n: c.entries })}
                </p>
              </div>
              <Badge tone={c.status === "open" ? "success" : c.status === "upcoming" ? "info" : "neutral"}>{t.challenges.status[c.status]}</Badge>
              <Badge tone="neutral">{t.challenges.kinds[c.kind]}</Badge>
              <DeleteChallengeButton id={c.id} title={c.title_en} />
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Trophy } from "lucide-react";
import { ChallengeCard } from "@/components/community/challenges";
import { CommunityNav } from "@/components/community/community-nav";
import { PageIntro } from "@/components/marketing/page-intro";
import { EmptyState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { listChallenges } from "@/lib/data/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.challenges.metaTitle, description: t.challenges.metaDescription };
}

export default async function ChallengesPage() {
  const { t } = await getT();
  const ch = t.challenges;
  return (
    <>
      <PageIntro eyebrow={t.community.eyebrow} title={ch.title} description={ch.description} />
      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <CommunityNav current="challenges" />
        <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
          <ChallengeList />
        </Suspense>
      </div>
    </>
  );
}

async function ChallengeList() {
  const { t, locale } = await getT();
  const ch = t.challenges;
  const all = await listChallenges(locale);
  if (all.length === 0) return <EmptyState icon={Trophy} title={ch.emptyTitle} description={ch.emptyBody} />;
  const live = all.filter((c) => c.status !== "ended");
  const past = all.filter((c) => c.status === "ended");
  return (
    <div className="space-y-12">
      {live.length > 0 && (
        <section aria-labelledby="live-challenges">
          <h2 id="live-challenges" className="mb-4 text-sm font-medium tracking-wide text-subtle uppercase">
            {ch.live}
          </h2>
          <ul className="grid gap-5 md:grid-cols-2">
            {live.map((c, i) => (
              <ChallengeCard key={c.id} challenge={c} featured={i === 0 && c.status === "open"} />
            ))}
          </ul>
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past-challenges">
          <h2 id="past-challenges" className="mb-4 text-sm font-medium tracking-wide text-subtle uppercase">
            {ch.past}
          </h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((c) => (
              <ChallengeCard key={c.id} challenge={c} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

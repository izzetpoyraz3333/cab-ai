import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, Crown, Sparkles } from "lucide-react";
import { AuthorChip, PostCard } from "@/components/community/cards";
import { Countdown } from "@/components/community/countdown";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getChallenge } from "@/lib/data/community";

export async function generateMetadata(props: PageProps<"/[locale]/community/challenges/[id]">): Promise<Metadata> {
  const [{ id }, { t, locale }] = await Promise.all([props.params, getT()]);
  const data = await getChallenge(id, locale);
  return { title: data?.challenge.title ?? t.challenges.title, description: data?.challenge.body };
}

export default async function ChallengePage(props: PageProps<"/[locale]/community/challenges/[id]">) {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link href="/community/challenges" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.challenges.back}
      </Link>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <ChallengeBody params={props.params} />
      </Suspense>
    </div>
  );
}

async function ChallengeBody({ params }: Pick<PageProps<"/[locale]/community/challenges/[id]">, "params">) {
  const { id } = await params;
  const { t, locale } = await getT();
  const data = await getChallenge(id, locale);
  if (!data) notFound();
  const { challenge, entries, signedIn, entered } = data;
  const ch = t.challenges;
  const winner = challenge.status === "ended" && entries[0] && entries[0].like_count > 0 ? entries[0] : null;

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/15 via-surface to-secondary/10 p-8 sm:p-10">
        <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={challenge.status === "open" ? "success" : challenge.status === "upcoming" ? "info" : "neutral"}>{ch.status[challenge.status]}</Badge>
            <Badge tone="neutral">{ch.kinds[challenge.kind]}</Badge>
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">{challenge.title}</h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">{challenge.body}</p>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-subtle">{challenge.status === "upcoming" ? ch.startsIn : ch.timeLeft}</dt>
              <dd className="mt-0.5 font-mono font-medium">
                {challenge.status === "ended" ? (
                  ch.ended
                ) : (
                  <Countdown
                    to={challenge.status === "upcoming" ? challenge.starts_at : challenge.ends_at}
                    fallback={formatDate(challenge.status === "upcoming" ? challenge.starts_at : challenge.ends_at, locale)}
                  />
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">{ch.dates}</dt>
              <dd className="mt-0.5 font-medium">
                {formatDate(challenge.starts_at, locale)} – {formatDate(challenge.ends_at, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">{ch.entriesLabel}</dt>
              <dd className="mt-0.5 font-medium">{challenge.entries}</dd>
            </div>
          </dl>
          {challenge.status === "open" && (
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {entered ? (
                <Badge tone="success">{ch.youEntered}</Badge>
              ) : (
                <Button asChild>
                  <Link href={signedIn ? "/dashboard/library" : `/register`}>
                    <Sparkles /> {ch.enter} <ArrowRight />
                  </Link>
                </Button>
              )}
              <p className="text-xs text-subtle">{ch.howTo}</p>
            </div>
          )}
        </div>
      </header>

      {winner && (
        <section aria-labelledby="winner-title" className="mt-8 flex flex-col gap-4 rounded-2xl border border-warning/40 bg-warning-soft/40 p-6 sm:flex-row sm:items-center">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-warning text-black">
            <Crown className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="winner-title" className="text-xs font-medium tracking-wide text-warning uppercase">
              {ch.winner}
            </h2>
            <Link href={`/community/posts/${winner.id}`} className="mt-1 block truncate text-lg font-semibold hover:text-accent-text">
              {winner.title}
            </Link>
            <p className="text-xs text-muted">{fmt(t.community.likeCount, { n: winner.like_count })}</p>
          </div>
          <AuthorChip author={winner.author} />
        </section>
      )}

      <section aria-labelledby="leaderboard-title" className="mt-10">
        <h2 id="leaderboard-title" className="mb-1 text-lg font-semibold">
          {ch.leaderboard}
        </h2>
        <p className="mb-5 text-sm text-muted">{ch.leaderboardHint}</p>
        {entries.length === 0 ? (
          <EmptyState icon={Sparkles} title={ch.noEntries} description={challenge.status === "open" ? ch.noEntriesOpen : ch.noEntriesClosed} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map((p, i) => (
              <PostCard key={p.id} post={p} rank={i + 1} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

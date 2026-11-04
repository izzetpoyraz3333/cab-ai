import Link from "next/link";
import { ArrowRight, Trophy, Users } from "lucide-react";
import { Badge } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { listChallenges, type Challenge } from "@/lib/data/community";
import { cn } from "@/lib/utils";
import { Countdown } from "./countdown";

/** Current challenge teaser for the top of the community showcase. */
export async function ChallengeBanner() {
  const { t, locale } = await getT();
  const open = (await listChallenges(locale)).find((c) => c.status === "open");
  if (!open) return null;
  return (
    <Link
      href={`/community/challenges/${open.id}`}
      className="group mb-8 flex flex-col gap-3 overflow-hidden rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/15 via-surface to-secondary/10 p-5 transition-colors hover:border-accent sm:flex-row sm:items-center sm:gap-5"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">
        <Trophy className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-xs font-medium tracking-wide text-accent-text uppercase">{t.challenges.current}</span>
        <span className="mt-0.5 block truncate text-lg font-semibold">{open.title}</span>
        <span className="mt-0.5 block text-xs text-muted">
          <Countdown to={open.ends_at} fallback={fmt(t.challenges.endsOn, { date: formatDate(open.ends_at, locale) })} /> ·{" "}
          {fmt(t.challenges.entries, { n: open.entries })}
        </span>
      </span>
      <span className="flex items-center gap-1.5 text-sm font-medium text-accent-text">
        {t.challenges.view} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

export async function ChallengeCard({ challenge, featured = false }: { challenge: Challenge; featured?: boolean }) {
  const { t, locale } = await getT();
  const ch = t.challenges;
  return (
    <li
      className={cn(
        "relative flex flex-col rounded-2xl border bg-surface p-6 transition-colors hover:border-border-strong",
        featured ? "border-accent/40 bg-gradient-to-br from-accent/10 to-surface" : "border-border",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={challenge.status === "open" ? "success" : challenge.status === "upcoming" ? "info" : "neutral"}>{ch.status[challenge.status]}</Badge>
        <Badge tone="neutral">{ch.kinds[challenge.kind]}</Badge>
      </div>
      <h3 className={cn("mt-4 font-semibold tracking-tight", featured ? "text-2xl" : "text-lg")}>
        <Link href={`/community/challenges/${challenge.id}`} className="after:absolute after:inset-0">
          {challenge.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{challenge.body}</p>
      <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
        {challenge.status === "open" ? (
          <Countdown to={challenge.ends_at} fallback={fmt(ch.endsOn, { date: formatDate(challenge.ends_at, locale) })} className="font-medium text-text" />
        ) : challenge.status === "upcoming" ? (
          <span>{fmt(ch.startsOn, { date: formatDate(challenge.starts_at, locale) })}</span>
        ) : (
          <span>{fmt(ch.endedOn, { date: formatDate(challenge.ends_at, locale) })}</span>
        )}
        <span className="flex items-center gap-1">
          <Users className="size-3.5" aria-hidden /> {fmt(ch.entries, { n: challenge.entries })}
        </span>
      </p>
    </li>
  );
}

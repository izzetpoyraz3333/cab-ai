"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { Check, Vote } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { votePoll } from "@/lib/actions/polls";
import type { PublicPoll } from "@/lib/data/polls";
import { cn } from "@/lib/utils";

const REFRESH_MS = 4000;

/** Poll results that refresh themselves while the tab is visible. */
export function useLivePoll(token: string, initial: PublicPoll | null) {
  const [poll, setPoll] = useState(initial);
  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/poll/${token}`, { cache: "no-store" });
        if (res.ok && !stopped) setPoll((await res.json()) as PublicPoll);
      } catch {
        /* offline: keep the last numbers */
      }
    }
    if (!initial) void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [token, initial]);
  return [poll, setPoll] as const;
}

/** Horizontal bar chart of the counts; the leading option is highlighted. */
export function PollBars({ poll, mine }: { poll: PublicPoll; mine?: number | null }) {
  const { t, fmt } = useI18n();
  const total = poll.counts.reduce((a, b) => a + b, 0);
  const top = Math.max(...poll.counts);
  return (
    <ul className="space-y-3" aria-label={t.polls.results}>
      {poll.options.map((option, i) => {
        const n = poll.counts[i] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <li key={i}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={cn("min-w-0", n === top && total > 0 && "font-semibold")}>
                {option} {mine === i && <span className="ml-1 text-xs text-accent-text">({t.polls.yourVote})</span>}
              </span>
              <span className="shrink-0 font-mono text-xs text-muted">
                {pct}% · {fmt(t.polls.votes, { n })}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
              <div
                className={cn("h-full rounded-full transition-[width] duration-700", n === top && total > 0 ? "bg-accent" : "bg-border-strong")}
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const voteKey = (token: string) => `vyra-poll-${token}`;
const noop = () => () => {};

/** The public voting widget: pick an option, then watch the live results. */
export function PollVoter({ token, initial }: { token: string; initial: PublicPoll }) {
  const { t, fmt } = useI18n();
  const p = t.polls;
  const [poll] = useLivePoll(token, initial);
  const stored = useSyncExternalStore(
    noop,
    () => {
      try {
        const v = window.localStorage.getItem(voteKey(token));
        return v === null ? null : Number(v);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const [mine, setMine] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const current = mine ?? stored;
  if (!poll) return null;
  const total = poll.counts.reduce((a, b) => a + b, 0);

  function vote(i: number) {
    startTransition(async () => {
      const r = await votePoll({ token, option: i });
      if (!r.ok) return void toast.error(r.error);
      setMine(i);
      try {
        window.localStorage.setItem(voteKey(token), String(i));
      } catch {
        /* storage blocked */
      }
      toast.success(p.thanks);
    });
  }

  return (
    <div className="space-y-6">
      {!poll.closed && (
        <div role="group" aria-label={p.choose} className="grid gap-2">
          {poll.options.map((option, i) => (
            <button
              key={i}
              type="button"
              disabled={pending}
              onClick={() => vote(i)}
              aria-pressed={current === i}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4 text-left text-[15px] transition-colors disabled:opacity-60",
                current === i ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-accent/50",
              )}
            >
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border", current === i ? "border-accent bg-accent text-white" : "border-border-strong")}>
                {current === i ? <Check className="size-3.5" /> : <span className="font-mono text-[11px] text-subtle">{String.fromCharCode(65 + i)}</span>}
              </span>
              {option}
            </button>
          ))}
        </div>
      )}
      {poll.closed && <p className="rounded-xl bg-bg-subtle p-3 text-sm text-muted">{p.closedNote}</p>}
      {(current !== null || poll.closed) && (
        <section aria-labelledby="poll-results" className="rounded-2xl border border-border bg-surface p-5">
          <h2 id="poll-results" className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Vote className="size-4 text-accent-text" aria-hidden /> {fmt(p.liveResults, { n: total })}
          </h2>
          <PollBars poll={poll} mine={current} />
        </section>
      )}
    </div>
  );
}

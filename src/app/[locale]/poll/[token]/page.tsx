import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PollVoter } from "@/components/polls/poll-results";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getPublicPoll } from "@/lib/data/polls";

/* Public headline poll: anyone with the link votes once (and may change their vote). */

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.polls.meta, robots: { index: false, follow: false } };
}

export default function PollPage(props: PageProps<"/[locale]/poll/[token]">) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-2xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 py-12">
        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
          <Body params={props.params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Body({ params }: Pick<PageProps<"/[locale]/poll/[token]">, "params">) {
  const { token } = await params;
  const [poll, { t }] = await Promise.all([getPublicPoll(token), getT()]);
  if (!poll) notFound();
  const p = t.polls;
  return (
    <>
      <p className="text-xs font-medium tracking-[0.2em] text-accent-text uppercase">{p.eyebrow}</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance">{poll.question}</h1>
      {poll.author && <p className="mt-2 text-sm text-muted">{fmt(p.askedBy, { name: poll.author })}</p>}
      <div className="mt-8">
        <PollVoter token={token} initial={poll} />
      </div>
      <div className="mt-12 flex flex-col items-center gap-3 border-t border-border pt-8 text-center">
        <p className="text-sm text-muted">{p.madeWith}</p>
        <Button asChild variant="secondary">
          <Link href="/register">
            {t.shareDeck.tryIt} <ArrowRight />
          </Link>
        </Button>
      </div>
    </>
  );
}

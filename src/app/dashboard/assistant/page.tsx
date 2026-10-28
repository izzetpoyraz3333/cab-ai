import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { getFeatureCost } from "@/lib/data/usage";
import { listAssets } from "@/lib/data/workspace";
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Assistant" };

export default function AssistantPage(props: PageProps<"/dashboard/assistant">) {
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="VYRA Assistant"
        description="Get pointed to the right tool, draft a campaign brief, or find and summarise your own saved work."
      />
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <AssistantBody searchParams={props.searchParams} />
      </Suspense>
      <p className="mt-6 flex items-start gap-2 text-xs text-subtle">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        The assistant can only read your own projects and library, and only suggests next steps — it never changes,
        deletes or publishes anything on its own.
      </p>
      <section aria-labelledby="assistant-history" className="mt-10">
        <h2 id="assistant-history" className="mb-3 text-[15px] font-semibold">
          Recent questions
        </h2>
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <AssistantHistory />
        </Suspense>
      </section>
    </div>
  );
}

async function AssistantBody({ searchParams }: Pick<PageProps<"/dashboard/assistant">, "searchParams">) {
  const [{ q }, feature] = await Promise.all([searchParams, getFeatureCost("assistant")]);
  return (
    <AssistantPanel
      cost={feature?.enabled ? feature.credit_cost : null}
      configured={isTextAIConfigured() && Boolean(feature?.enabled)}
      initialQuestion={typeof q === "string" ? q.slice(0, 1000) : ""}
    />
  );
}

async function AssistantHistory() {
  const notes = await listAssets({ type: "assistant_note" });
  if (notes.items.length === 0) return <p className="text-sm text-muted">Your questions and answers will be saved here.</p>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
      {notes.items.slice(0, 10).map((n) => (
        <li key={n.id}>
          <Link href={`/dashboard/library/${n.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-hover">
            <span className="truncate">{n.title}</span>
            <span className="shrink-0 text-xs text-subtle">{relativeTime(n.created_at)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

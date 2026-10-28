import type { Metadata } from "next";
import { getT } from "@/i18n/server";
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
import { relativeTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.assistant.metaTitle };
}

export default async function AssistantPage(props: PageProps<"/[locale]/dashboard/assistant">) {
  const { t } = await getT();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t.assistant.title}
        description={t.assistant.description}
      />
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <AssistantBody searchParams={props.searchParams} />
      </Suspense>
      <p className="mt-6 flex items-start gap-2 text-xs text-subtle">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {t.assistant.safety}
      </p>
      <section aria-labelledby="assistant-history" className="mt-10">
        <h2 id="assistant-history" className="mb-3 text-[15px] font-semibold">
          {t.assistant.recent}
        </h2>
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <AssistantHistory />
        </Suspense>
      </section>
    </div>
  );
}

async function AssistantBody({ searchParams }: Pick<PageProps<"/[locale]/dashboard/assistant">, "searchParams">) {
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
  const [notes, { t, locale }] = await Promise.all([listAssets({ type: "assistant_note" }), getT()]);
  if (notes.items.length === 0) return <p className="text-sm text-muted">{t.assistant.recentEmpty}</p>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
      {notes.items.slice(0, 10).map((n) => (
        <li key={n.id}>
          <Link href={`/dashboard/library/${n.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-hover">
            <span className="truncate">{n.title}</span>
            <span className="shrink-0 text-xs text-subtle">{relativeTime(n.created_at, locale)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

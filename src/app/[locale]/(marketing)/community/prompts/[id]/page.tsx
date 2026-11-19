import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AuthorChip } from "@/components/community/cards";
import { toCommentViews } from "@/components/community/comment-views";
import { SaveToCollectionButton } from "@/components/community/collections";
import { CommentThread, ForkButton, LikeButton, ReportButton } from "@/components/community/interactions";
import { TemplateRunner } from "@/components/prompts/template-runner";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getCommunityPrompt, getRemixTree } from "@/lib/data/community";
import { RemixTree } from "@/components/community/remix-tree";

export async function generateMetadata(props: PageProps<"/[locale]/community/prompts/[id]">): Promise<Metadata> {
  const [{ id }, { t }] = await Promise.all([props.params, getT()]);
  const data = await getCommunityPrompt(id);
  return { title: data ? data.prompt.title : t.community.promptMeta, description: data?.prompt.description ?? undefined };
}

export default async function CommunityPromptPage(props: PageProps<"/[locale]/community/prompts/[id]">) {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/community/prompts" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.community.promptsTitle}
      </Link>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <PromptBody params={props.params} />
      </Suspense>
    </div>
  );
}

async function PromptBody({ params }: Pick<PageProps<"/[locale]/community/prompts/[id]">, "params">) {
  const { id } = await params;
  const [data, { t, locale }, tree] = await Promise.all([getCommunityPrompt(id), getT(), getRemixTree(id)]);
  if (!data) notFound();
  const { prompt, comments, viewerId, remixOf } = data;
  const c = t.community;
  const next = `/community/prompts/${prompt.id}`;
  const signedIn = Boolean(viewerId);

  return (
    <article>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="neutral">{(t.options.promptCategories as Record<string, string>)[prompt.category] ?? prompt.category}</Badge>
        <Badge tone="neutral">{(t.options.languages as Record<string, string>)[prompt.language] ?? prompt.language}</Badge>
        {prompt.tags.map((tag) => (
          <Link key={tag} href={`/community/tags/${encodeURIComponent(tag)}`} className="rounded-md focus-visible:outline-2 focus-visible:outline-ring">
            <Badge tone="info" className="hover:brightness-125">#{tag}</Badge>
          </Link>
        ))}
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{prompt.title}</h1>
      {prompt.description && <p className="mt-2 text-muted">{prompt.description}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-subtle">
        <AuthorChip author={prompt.author} />
        <span>{fmt(c.forkCount, { n: prompt.fork_count })}</span>
        {prompt.recentLikes > 0 && <span>{fmt(c.weekLikes, { n: prompt.recentLikes })}</span>}
      </div>
      {remixOf && (
        <p className="mt-3 text-sm text-muted">
          {c.remixOf}{" "}
          <Link href={`/community/prompts/${remixOf.id}`} className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
            {remixOf.title}
          </Link>
          {remixOf.author && <> · @{remixOf.author.username}</>}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <LikeButton kind="prompt" id={prompt.id} liked={prompt.liked} count={prompt.like_count} signedIn={signedIn} next={next} />
        <ForkButton id={prompt.id} signedIn={signedIn} next={next} />
        <SaveToCollectionButton targetType="prompt" targetId={prompt.id} signedIn={signedIn} next={next} />
        <TemplateRunner template={prompt} />
        {prompt.user_id && prompt.user_id !== viewerId && (
          <span className="ml-auto">
            <ReportButton targetType="prompt" targetId={prompt.id} signedIn={signedIn} next={next} />
          </span>
        )}
      </div>

      <section aria-label={c.template} className="mt-6 rounded-xl border border-border bg-surface p-5">
        <h2 className="text-xs font-medium tracking-wide text-subtle uppercase">{c.template}</h2>
        <p className="mt-3 font-mono text-sm leading-relaxed whitespace-pre-wrap">{prompt.template}</p>
        {prompt.variables.length > 0 && (
          <p className="mt-4 text-xs text-subtle">
            {c.variables}: {prompt.variables.map((v) => `{{${v}}}`).join(", ")}
          </p>
        )}
      </section>

      {tree && <RemixTree tree={tree} currentId={prompt.id} />}
      <CommentThread targetType="prompt" targetId={prompt.id} comments={toCommentViews(comments, locale, c.curated)} viewerId={viewerId} next={next} />
    </article>
  );
}

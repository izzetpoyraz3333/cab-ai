import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Hash } from "lucide-react";
import { PostCard, PromptCard } from "@/components/community/cards";
import { CommunityNav } from "@/components/community/community-nav";
import { EmptyState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { listCommunityPrompts, listPosts, normalizeTag } from "@/lib/data/community";

export async function generateMetadata(props: PageProps<"/[locale]/community/tags/[tag]">): Promise<Metadata> {
  const [{ tag }, { t }] = await Promise.all([props.params, getT()]);
  const name = normalizeTag(decodeURIComponent(tag));
  return { title: name ? `#${name}` : t.search.meta, description: name ? fmt(t.search.tagDescription, { tag: name }) : undefined };
}

export default function TagPage(props: PageProps<"/[locale]/community/tags/[tag]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Body params={props.params} />
      </Suspense>
    </div>
  );
}

async function Body({ params }: Pick<PageProps<"/[locale]/community/tags/[tag]">, "params">) {
  const { tag: raw } = await params;
  const tag = normalizeTag(decodeURIComponent(raw));
  if (!tag) notFound();
  const [posts, prompts, { t }] = await Promise.all([listPosts({ tag, sort: "trending" }), listCommunityPrompts({ tag, sort: "top" }), getT()]);
  const s = t.search;
  return (
    <>
      <CommunityNav current="search" />
      <header className="mb-8 flex items-center gap-4">
        <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-text">
          <Hash className="size-7" aria-hidden />
        </span>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">#{tag}</h1>
          <p className="mt-1 text-sm text-muted">{fmt(s.tagCounts, { posts: posts.total, prompts: prompts.total })}</p>
        </div>
      </header>
      {posts.total + prompts.total === 0 ? (
        <EmptyState icon={Hash} title={s.noResults} description={s.tagEmpty} />
      ) : (
        <>
          {posts.items.length > 0 && (
            <section aria-labelledby="tag-posts" className="mb-10">
              <h2 id="tag-posts" className="mb-4 text-[15px] font-semibold">
                {s.posts}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {posts.items.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </ul>
            </section>
          )}
          {prompts.items.length > 0 && (
            <section aria-labelledby="tag-prompts">
              <h2 id="tag-prompts" className="mb-4 text-[15px] font-semibold">
                {s.prompts}
              </h2>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {prompts.items.map((p) => (
                  <PromptCard key={p.id} prompt={p} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

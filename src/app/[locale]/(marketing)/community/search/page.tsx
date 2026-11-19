import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { Avatar, PostCard, PromptCard, authorName } from "@/components/community/cards";
import { CommunityNav } from "@/components/community/community-nav";
import { PageIntro } from "@/components/marketing/page-intro";
import { EmptyState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { listCommunityPrompts, listPopularTags, listPosts, searchPeopleAndCollections } from "@/lib/data/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.search.meta, robots: { index: false } };
}

export default async function SearchPage(props: PageProps<"/[locale]/community/search">) {
  const { t } = await getT();
  return (
    <>
      <PageIntro eyebrow={t.community.eyebrow} title={t.search.title} description={t.search.description} />
      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <CommunityNav current="search" />
        <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}

function Section({ id, title, count, children }: { id: string; title: string; count: number; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="mb-4 text-[15px] font-semibold">
        {title} <span className="text-subtle">({count})</span>
      </h2>
      {children}
    </section>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/[locale]/community/search">, "searchParams">) {
  const raw = await searchParams;
  const q = typeof raw.q === "string" ? raw.q.trim().slice(0, 80) : "";
  const { t } = await getT();
  const s = t.search;

  const form = (
    <form role="search" action="/community/search" className="flex gap-2">
      <label htmlFor="community-q" className="sr-only">
        {s.label}
      </label>
      <input
        id="community-q"
        name="q"
        type="search"
        defaultValue={q}
        maxLength={80}
        placeholder={s.placeholder}
        className="h-11 flex-1 rounded-xl border border-border bg-surface px-4 text-sm text-text placeholder:text-subtle focus-visible:border-accent focus-visible:outline-none"
      />
      <button type="submit" className="flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">
        <Search className="size-4" aria-hidden /> {s.submit}
      </button>
    </form>
  );

  if (!q) {
    const tags = await listPopularTags();
    return (
      <>
        {form}
        {tags.length > 0 && (
          <section aria-labelledby="popular-tags" className="mt-10">
            <h2 id="popular-tags" className="mb-3 text-[15px] font-semibold">
              {s.popularTags}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li key={tag.tag}>
                  <Link
                    href={`/community/tags/${encodeURIComponent(tag.tag)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-sm hover:border-accent/50"
                  >
                    #{tag.tag} <span className="text-xs text-subtle">{tag.uses}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  const [prompts, posts, { people, collections }] = await Promise.all([
    listCommunityPrompts({ q, sort: "top" }),
    listPosts({ q, sort: "trending" }),
    searchPeopleAndCollections(q),
  ]);
  const total = prompts.total + posts.total + people.length + collections.length;

  return (
    <>
      {form}
      <p className="mt-4 text-sm text-muted" role="status">
        {fmt(s.resultsFor, { n: total, q })}
      </p>
      {total === 0 && (
        <div className="mt-8">
          <EmptyState icon={Search} title={s.noResults} description={s.noResultsBody} />
        </div>
      )}
      {people.length > 0 && (
        <Section id="res-people" title={s.people} count={people.length}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => (
              <li key={p.id}>
                <Link href={`/u/${p.username}`} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 hover:border-border-strong">
                  <Avatar name={authorName(p, p.username)} src={p.avatar_url} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{authorName(p, p.username)}</span>
                    <span className="block truncate text-xs text-subtle">
                      @{p.username} · {fmt(t.community.followers, { n: p.follower_count })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {posts.items.length > 0 && (
        <Section id="res-posts" title={s.posts} count={posts.total}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.items.slice(0, 9).map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </ul>
        </Section>
      )}
      {prompts.items.length > 0 && (
        <Section id="res-prompts" title={s.prompts} count={prompts.total}>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {prompts.items.slice(0, 9).map((p) => (
              <PromptCard key={p.id} prompt={p} />
            ))}
          </ul>
        </Section>
      )}
      {collections.length > 0 && (
        <Section id="res-collections" title={s.collections} count={collections.length}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {collections.map((k) => (
              <li key={k.id}>
                <Link href={`/community/collections/${k.id}`} className="block rounded-xl border border-border bg-surface p-4 hover:border-border-strong">
                  <p className="truncate font-medium">{k.title}</p>
                  <p className="mt-1 text-xs text-subtle">
                    {fmt(t.collections.items, { n: k.item_count })}
                    {k.username ? ` · @${k.username}` : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Users } from "lucide-react";
import { ChallengeBanner } from "@/components/community/challenges";
import { CommunityNav } from "@/components/community/community-nav";
import { Avatar, PostCard, PromptCard, QueryTabs, authorName } from "@/components/community/cards";
import { Pagination } from "@/components/dashboard/pagination";
import { PageIntro } from "@/components/marketing/page-intro";
import { EmptyState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth/session";
import { listCommunityPrompts, listPosts, listTopCreators, parsePostSort } from "@/lib/data/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.community.metaTitle, description: t.community.metaDescription };
}

export default async function CommunityPage(props: PageProps<"/[locale]/community">) {
  const { t } = await getT();
  const c = t.community;
  return (
    <>
      <PageIntro eyebrow={c.eyebrow} title={c.title} description={c.description} />
      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <CommunityNav current="showcase" />
        <Suspense fallback={null}>
          <ChallengeBanner />
        </Suspense>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Suspense fallback={<FeedSkeleton />}>
            <Feed searchParams={props.searchParams} />
          </Suspense>
          <aside className="space-y-8">
            <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
              <TopPrompts />
            </Suspense>
            <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
              <TopCreators />
            </Suspense>
          </aside>
        </div>
      </div>
    </>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-72 rounded-xl" />
      ))}
    </div>
  );
}

async function Feed({ searchParams }: Pick<PageProps<"/[locale]/community">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const sort = parsePostSort(str("sort"));
  const kind = ["campaign", "visual_prompt", "scene_3d"].includes(str("kind") ?? "") ? str("kind") : undefined;
  const [posts, user, { t }] = await Promise.all([listPosts({ sort, kind, page: str("page") }), getSessionUser(), getT()]);
  const c = t.community;
  const query = { sort, kind };

  return (
    <section aria-labelledby="showcase-title" className="min-w-0">
      <h2 id="showcase-title" className="sr-only">
        {c.showcase}
      </h2>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <QueryTabs
          label={c.sort}
          param="sort"
          basePath="/community"
          current={sort}
          query={query}
          options={(["trending", "new", "following"] as const).map((v) => ({ value: v, label: c.sorts[v] }))}
        />
        <QueryTabs
          label={c.kind}
          param="kind"
          basePath="/community"
          current={kind ?? ""}
          query={query}
          options={[
            { value: "", label: c.kinds.all },
            ...(["campaign", "visual_prompt", "scene_3d"] as const).map((v) => ({ value: v, label: c.kinds[v] })),
          ]}
        />
      </div>
      {posts.items.length === 0 ? (
        sort === "following" ? (
          <EmptyState
            icon={Users}
            title={c.emptyFollowing}
            description={user ? c.emptyFollowingBody : c.followingSignIn}
            action={user ? undefined : { label: c.signIn, href: "/login?next=%2Fcommunity%3Fsort%3Dfollowing" }}
          />
        ) : (
          <EmptyState
            icon={Users}
            title={c.emptyShowcase}
            description={c.emptyShowcaseBody}
            action={{ label: c.shareCta, href: user ? "/dashboard/library" : "/register" }}
          />
        )
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2">
            {posts.items.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </ul>
          <div className="mt-8">
            <Pagination page={posts.page} pageCount={posts.pageCount} basePath="/community" params={query} />
          </div>
        </>
      )}
    </section>
  );
}

async function TopPrompts() {
  const [prompts, { t }] = await Promise.all([listCommunityPrompts({ sort: "top" }), getT()]);
  const c = t.community;
  return (
    <section aria-labelledby="top-prompts">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="top-prompts" className="text-[15px] font-semibold">
          {c.topPrompts}
        </h2>
        <Link href="/community/prompts" className="inline-flex items-center gap-1 text-xs text-accent-text hover:underline">
          {c.seeAll} <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
      <ul className="space-y-3">
        {prompts.items.slice(0, 4).map((p) => (
          <PromptCard key={p.id} prompt={p} />
        ))}
      </ul>
    </section>
  );
}

async function TopCreators() {
  const [creators, { t }] = await Promise.all([listTopCreators(6), getT()]);
  const c = t.community;
  if (creators.length === 0) return null;
  return (
    <section aria-labelledby="top-creators">
      <h2 id="top-creators" className="mb-3 text-[15px] font-semibold">
        {c.topCreators}
      </h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
        {creators.map((u) => {
          const name = authorName({ username: u.username, display_name: u.display_name, avatar_url: u.avatar_url }, u.username);
          return (
            <li key={u.id}>
              <Link href={`/u/${u.username}`} className="flex items-center gap-3 p-3 transition-colors hover:bg-surface-hover">
                <Avatar name={name} src={u.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{name}</span>
                  <span className="block truncate text-xs text-subtle">@{u.username}</span>
                </span>
                <span className="text-right text-xs text-subtle">
                  {fmt(c.followers, { n: u.follower_count })}
                  <br />
                  {fmt(c.likeCount, { n: u.likes })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

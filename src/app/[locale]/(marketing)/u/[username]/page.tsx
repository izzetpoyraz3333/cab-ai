import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar, PostCard, PromptCard, authorName } from "@/components/community/cards";
import { FollowButton, ReportButton } from "@/components/community/interactions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getPublicProfile, listCommunityPrompts, listPosts, listPublicCollections } from "@/lib/data/community";
import { badgesFor } from "@/lib/community/badges";
import { Badge } from "@/components/ui/surfaces";

export async function generateMetadata(props: PageProps<"/[locale]/u/[username]">): Promise<Metadata> {
  const [{ username }, { t }] = await Promise.all([props.params, getT()]);
  const profile = await getPublicProfile(username);
  if (!profile) return { title: t.community.title };
  const name = authorName(profile.card, profile.card.username);
  return { title: fmt(t.community.profileMeta, { name }), description: profile.card.bio ?? undefined };
}

export default function PublicProfilePage(props: PageProps<"/[locale]/u/[username]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <ProfileBody params={props.params} />
      </Suspense>
    </div>
  );
}

async function ProfileBody({ params }: Pick<PageProps<"/[locale]/u/[username]">, "params">) {
  const { username } = await params;
  const [profile, { t, locale }] = await Promise.all([getPublicProfile(username), getT()]);
  if (!profile) notFound();
  const { card, following, isMe, signedIn, stats } = profile;
  const [prompts, posts, collections] = await Promise.all([
    listCommunityPrompts({ sort: "new", authorId: card.id }),
    listPosts({ sort: "new", authorId: card.id }),
    listPublicCollections(card.id),
  ]);
  const badges = badgesFor({ ...stats, followers: card.follower_count });
  const c = t.community;
  const name = authorName(card, card.username);
  const next = `/u/${card.username}`;

  return (
    <>
      <header className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
        <Avatar name={name} src={card.avatar_url} className="size-20 text-2xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-subtle">@{card.username}</p>
          <p className="mt-3 max-w-2xl text-sm text-muted whitespace-pre-line">{card.bio || c.noBio}</p>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li>{fmt(c.followers, { n: card.follower_count })}</li>
            <li>{fmt(c.followingCount, { n: card.following_count })}</li>
            <li>{fmt(c.promptsCount, { n: stats.prompts })}</li>
            <li>{fmt(c.postsCount, { n: stats.posts })}</li>
            <li>{fmt(c.likesReceived, { n: stats.likes })}</li>
          </ul>
          {badges.length > 0 && (
            <ul aria-label={t.badges.label} className="mt-3 flex flex-wrap gap-1.5">
              {badges.map((b) => (
                <li key={b}>
                  <Badge tone="accent" title={t.badges.hints[b]}>
                    {t.badges.names[b]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-subtle">{fmt(c.joined, { date: formatDate(card.created_at, locale) })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isMe ? (
            <>
              <p className="sr-only">{c.yourProfile}</p>
              <Button asChild size="sm" variant="secondary">
                <Link href="/dashboard/settings/profile">{c.editProfile}</Link>
              </Button>
            </>
          ) : (
            <>
              <FollowButton userId={card.id} following={following} signedIn={signedIn} next={next} />
              <ReportButton targetType="user" targetId={card.id} signedIn={signedIn} next={next} compact />
            </>
          )}
        </div>
      </header>

      <section aria-labelledby="profile-posts" className="mt-10">
        <h2 id="profile-posts" className="mb-4 text-[15px] font-semibold">
          {c.publicPosts}
        </h2>
        {posts.items.length === 0 ? (
          <p className="text-sm text-muted">{c.nothingYet}</p>
        ) : (
          <>
            {posts.items.some((p) => p.pinned) && (
              <div className="mb-6 rounded-2xl border border-accent/30 bg-accent/5 p-4">
                <h3 className="mb-3 text-xs font-medium tracking-wide text-accent-text uppercase">{c.pinnedTitle}</h3>
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {posts.items.filter((p) => p.pinned).map((p) => (
                    <PostCard key={p.id} post={p} />
                  ))}
                </ul>
              </div>
            )}
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {posts.items.filter((p) => !p.pinned).map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </ul>
          </>
        )}
      </section>

      {collections.length > 0 && (
        <section aria-labelledby="profile-collections" className="mt-10">
          <h2 id="profile-collections" className="mb-4 text-[15px] font-semibold">
            {t.collections.title}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {collections.map((k) => (
              <li key={k.id}>
                <Link href={`/community/collections/${k.id}`} className="block rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong">
                  <p className="truncate font-medium">{k.title}</p>
                  <p className="mt-1 text-xs text-subtle">{fmt(t.collections.items, { n: k.item_count })}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="profile-prompts" className="mt-10">
        <h2 id="profile-prompts" className="mb-4 text-[15px] font-semibold">
          {c.publicPrompts}
        </h2>
        {prompts.items.length === 0 ? (
          <p className="text-sm text-muted">{c.nothingYet}</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {prompts.items.map((p) => (
              <PromptCard key={p.id} prompt={p} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

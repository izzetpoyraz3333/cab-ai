import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AuthorChip, postKindIcons } from "@/components/community/cards";
import { toCommentViews } from "@/components/community/comment-views";
import { SaveToCollectionButton } from "@/components/community/collections";
import { CommentThread, DeletePostButton, LikeButton, PinPostButton, ReportButton } from "@/components/community/interactions";
import { PostContent } from "@/components/community/post-content";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getPost } from "@/lib/data/community";

export async function generateMetadata(props: PageProps<"/[locale]/community/posts/[id]">): Promise<Metadata> {
  const [{ id }, { t }] = await Promise.all([props.params, getT()]);
  const data = await getPost(id);
  return { title: data ? data.post.title : t.community.postMeta, description: data?.post.caption ?? data?.post.preview.slice(0, 160) };
}

export default async function CommunityPostPage(props: PageProps<"/[locale]/community/posts/[id]">) {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link href="/community" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.community.showcase}
      </Link>
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <PostBody params={props.params} />
      </Suspense>
    </div>
  );
}

async function PostBody({ params }: Pick<PageProps<"/[locale]/community/posts/[id]">, "params">) {
  const { id } = await params;
  const [data, { t, locale }] = await Promise.all([getPost(id), getT()]);
  if (!data) notFound();
  const { post, content, comments, viewerId } = data;
  const c = t.community;
  const next = `/community/posts/${post.id}`;
  const signedIn = Boolean(viewerId);
  const Icon = postKindIcons[post.kind];
  const mine = viewerId === post.user_id;

  return (
    <article>
      <p className="inline-flex items-center gap-1.5 text-xs text-subtle">
        <Icon className="size-3.5" aria-hidden /> {c.kinds[post.kind]} · {relativeTime(post.created_at, locale)}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{post.title}</h1>
      {post.caption && <p className="mt-3 text-muted whitespace-pre-line">{post.caption}</p>}
      {post.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.tags.map((tag) => (
            <Link key={tag} href={`/community/tags/${encodeURIComponent(tag)}`} className="rounded-md focus-visible:outline-2 focus-visible:outline-ring">
              <Badge tone="info" className="hover:brightness-125">#{tag}</Badge>
            </Link>
          ))}
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <AuthorChip author={post.author} />
        <LikeButton kind="post" id={post.id} liked={post.liked} count={post.like_count} signedIn={signedIn} next={next} />
        <SaveToCollectionButton targetType="post" targetId={post.id} signedIn={signedIn} next={next} />
        <span className="ml-auto">
          {mine ? (
            <>
              <PinPostButton postId={post.id} pinned={post.pinned} />
              <DeletePostButton postId={post.id} />
            </>
          ) : <ReportButton targetType="post" targetId={post.id} signedIn={signedIn} next={next} />}
        </span>
      </div>
      <div className="mt-8">
        <PostContent kind={post.kind} content={content} />
      </div>
      <CommentThread targetType="post" targetId={post.id} comments={toCommentViews(comments, locale, c.curated)} viewerId={viewerId} next={next} />
    </article>
  );
}

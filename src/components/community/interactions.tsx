"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Flag, Heart, Pin, PinOff, Send, Share2, Trash2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import {
  addComment,
  deleteComment,
  deletePost,
  setPostPinned,
  forkPrompt,
  loadOpenChallenges,
  markNotificationsRead,
  publishAsset,
  reportContent,
  toggleFollow,
  togglePostLike,
  togglePromptLike,
} from "@/lib/actions/community";
import { cn } from "@/lib/utils";

/** Where an anonymous visitor goes to sign in and come back. */
const loginHref = (next: string) => `/login?next=${encodeURIComponent(next)}`;

export function LikeButton({
  kind,
  id,
  liked: initialLiked,
  count: initialCount,
  signedIn,
  next,
  size = "sm",
}: {
  kind: "prompt" | "post";
  id: string;
  liked: boolean;
  count: number;
  signedIn: boolean;
  next: string;
  size?: "sm" | "md";
}) {
  const { t, fmt } = useI18n();
  const c = t.community;
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Button asChild variant="secondary" size={size} title={c.signInToLike}>
        <Link href={loginHref(next)} aria-label={`${c.signInToLike} (${fmt(c.likeCount, { n: count })})`}>
          <Heart /> {count}
        </Link>
      </Button>
    );
  }

  function toggle() {
    const nextLiked = !liked;
    // Optimistic: flip now, settle with the server's count.
    setLiked(nextLiked);
    setCount((n) => Math.max(0, n + (nextLiked ? 1 : -1)));
    startTransition(async () => {
      const action = kind === "prompt" ? togglePromptLike : togglePostLike;
      const result = await action(id, nextLiked);
      if (!result.ok) {
        setLiked(!nextLiked);
        setCount((n) => Math.max(0, n + (nextLiked ? -1 : 1)));
        toast.error(result.error);
        return;
      }
      setCount(result.data.count);
    });
  }

  return (
    <Button
      variant={liked ? "primary" : "secondary"}
      size={size}
      onClick={toggle}
      disabled={pending}
      aria-pressed={liked}
      aria-label={`${liked ? c.liked : c.like} (${fmt(c.likeCount, { n: count })})`}
    >
      <Heart className={cn(liked && "fill-current")} /> {count}
    </Button>
  );
}

export function FollowButton({ userId, following: initial, signedIn, next }: { userId: string; following: boolean; signedIn: boolean; next: string }) {
  const { t } = useI18n();
  const c = t.community;
  const [following, setFollowing] = useState(initial);
  const [pending, startTransition] = useTransition();
  if (!signedIn) {
    return (
      <Button asChild size="sm">
        <Link href={loginHref(next)}>
          <UserPlus /> {c.follow}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant={following ? "secondary" : "primary"}
      loading={pending}
      aria-pressed={following}
      onClick={() =>
        startTransition(async () => {
          const result = await toggleFollow(userId, !following);
          if (!result.ok) return void toast.error(result.error);
          setFollowing(result.data.following);
        })
      }
    >
      {following ? <UserCheck /> : <UserPlus />} {following ? c.following : c.follow}
    </Button>
  );
}

export function ForkButton({ id, signedIn, next }: { id: string; signedIn: boolean; next: string }) {
  const { t } = useI18n();
  const c = t.community;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (!signedIn) {
    return (
      <Button asChild size="sm" variant="secondary">
        <Link href={loginHref(next)}>
          <BookmarkPlus /> {c.fork}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await forkPrompt(id);
          if (!result.ok) return void toast.error(result.error);
          toast.success(c.forked, { action: { label: c.openMyPrompts, onClick: () => router.push("/dashboard/prompts?owner=mine") } });
        })
      }
    >
      <BookmarkPlus /> {c.fork}
    </Button>
  );
}

export function ReportButton({
  targetType,
  targetId,
  signedIn,
  next,
  compact = false,
}: {
  targetType: "prompt" | "post" | "comment" | "user";
  targetId: string;
  signedIn: boolean;
  next: string;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const c = t.community;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<"spam" | "abuse" | "sexual" | "copyright" | "other">("spam");
  const [details, setDetails] = useState("");
  const [pending, startTransition] = useTransition();
  const trigger = (
    <Button size={compact ? "icon-sm" : "sm"} variant="ghost" className="text-subtle" aria-label={c.report}>
      <Flag /> {!compact && c.report}
    </Button>
  );
  if (!signedIn) {
    return (
      <Button asChild size={compact ? "icon-sm" : "sm"} variant="ghost" className="text-subtle" aria-label={c.report}>
        <Link href={loginHref(next)}>
          <Flag /> {!compact && c.report}
        </Link>
      </Button>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{c.reportTitle}</DialogTitle>
          <DialogDescription>{c.reportBody}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await reportContent({ targetType, targetId, reason, details });
              if (!result.ok) return void toast.error(result.error);
              toast.success(c.reported);
              setOpen(false);
              setDetails("");
            });
          }}
        >
          <Field label={c.reportReason} htmlFor={`reason-${targetId}`}>
            <Select id={`reason-${targetId}`} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
              {(Object.keys(c.reasons) as (keyof typeof c.reasons)[]).map((r) => (
                <option key={r} value={r}>
                  {c.reasons[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={c.reportDetails} htmlFor={`details-${targetId}`} optional>
            <Textarea id={`details-${targetId}`} rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" loading={pending}>
              {c.reportSend}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type CommentView = { id: string; user_id: string; body: string; created_at: string; authorName: string; authorUsername: string | null; when: string };

export function CommentThread({
  targetType,
  targetId,
  comments,
  viewerId,
  next,
}: {
  targetType: "post" | "prompt";
  targetId: string;
  comments: CommentView[];
  viewerId: string | null;
  next: string;
}) {
  const { t, fmt } = useI18n();
  const c = t.community;
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <section aria-labelledby={`comments-${targetId}`} className="mt-10">
      <h2 id={`comments-${targetId}`} className="text-[15px] font-semibold">
        {c.comments} <span className="text-subtle">({comments.length})</span>
      </h2>
      {viewerId ? (
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            startTransition(async () => {
              const result = await addComment({ targetType, targetId, body });
              if (!result.ok) return void toast.error(result.error);
              setBody("");
            });
          }}
        >
          <label htmlFor={`comment-${targetId}`} className="sr-only">
            {c.addComment}
          </label>
          <Textarea
            id={`comment-${targetId}`}
            rows={3}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={c.commentPlaceholder}
          />
          <Button type="submit" size="sm" className="self-end" loading={pending} disabled={!body.trim()}>
            <Send /> {c.postComment}
          </Button>
        </form>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border-strong p-4 text-sm text-muted">
          {c.signInToComment}{" "}
          <Link href={loginHref(next)} className="text-accent-text hover:underline">
            {c.signIn}
          </Link>
        </p>
      )}
      {comments.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{c.noComments}</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {comments.map((m) => (
            <li key={m.id} className="rounded-lg border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-subtle">
                <span>
                  {m.authorUsername ? (
                    <Link href={`/u/${m.authorUsername}`} className="font-medium text-text hover:underline">
                      {m.authorName}
                    </Link>
                  ) : (
                    m.authorName
                  )}{" "}
                  · {m.when}
                </span>
                <span className="flex items-center">
                  {viewerId === m.user_id ? (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-subtle hover:text-danger"
                      aria-label={c.deleteComment}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await deleteComment(m.id);
                          if (!result.ok) toast.error(result.error);
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  ) : (
                    <ReportButton targetType="comment" targetId={m.id} signedIn={Boolean(viewerId)} next={next} compact />
                  )}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only">{fmt(c.commentCount, { n: comments.length })}</p>
    </section>
  );
}

export function ShareToCommunityButton({ assetId }: { assetId: string }) {
  const { t } = useI18n();
  const c = t.community;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [challenges, setChallenges] = useState<{ id: string; title: string; kind: string }[]>([]);
  const [challengeId, setChallengeId] = useState("");
  const [pending, startTransition] = useTransition();
  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next)
      void loadOpenChallenges().then((r) => {
        if (r.ok) setChallenges(r.data);
      });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <Share2 /> {c.share}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{c.shareTitle}</DialogTitle>
          <DialogDescription>{c.shareBody}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await publishAsset({ assetId, caption, tags, challengeId });
              if (!result.ok) return void toast.error(result.error);
              setOpen(false);
              toast.success(c.published, { action: { label: c.viewPost, onClick: () => router.push(`/community/posts/${result.data.id}`) } });
            });
          }}
        >
          <Field label={c.caption} htmlFor={`caption-${assetId}`} optional>
            <Textarea id={`caption-${assetId}`} rows={3} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={c.captionPlaceholder} />
          </Field>
          <Field label={c.tags} htmlFor={`tags-${assetId}`} optional hint={c.tagsHint}>
            <Input id={`tags-${assetId}`} value={tags} onChange={(e) => setTags(e.target.value)} maxLength={200} />
          </Field>
          {challenges.length > 0 && (
            <Field label={t.challenges.enterLabel} htmlFor={`challenge-${assetId}`} optional hint={t.challenges.enterHint}>
              <Select id={`challenge-${assetId}`} value={challengeId} onChange={(e) => setChallengeId(e.target.value)}>
                <option value="">{t.challenges.noEntry}</option>
                {challenges.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                    {ch.kind !== "any" ? ` · ${t.community.kinds[ch.kind as "campaign" | "visual_prompt" | "scene_3d"]}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" loading={pending}>
              <Share2 /> {c.publish}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PinPostButton({ postId, pinned: initial }: { postId: string; pinned: boolean }) {
  const { t } = useI18n();
  const c = t.community;
  const [pinned, setPinned] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={pinned}
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await setPostPinned(postId, !pinned);
          if (!r.ok) return void toast.error(r.error);
          setPinned(r.data.pinned);
          toast.success(r.data.pinned ? c.pinned : c.unpinned);
        })
      }
    >
      {pinned ? <PinOff /> : <Pin />} {pinned ? c.unpin : c.pin}
    </Button>
  );
}

export function DeletePostButton({ postId }: { postId: string }) {
  const { t } = useI18n();
  const c = t.community;
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> {c.deletePost}
        </Button>
      }
      title={c.deletePostTitle}
      description={c.deletePostBody}
      confirmLabel={c.deletePost}
      destructive
      onConfirm={async () => {
        const result = await deletePost(postId);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success(c.postDeleted);
        router.push("/community");
      }}
    />
  );
}

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={disabled}
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await markNotificationsRead();
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      {t.notifications.markAllRead}
    </Button>
  );
}

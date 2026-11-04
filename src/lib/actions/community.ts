"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionT } from "@/i18n/server";
import { contextOf, requireUser } from "@/lib/auth/session";
import { asUser, one, pgErrorCode, pgErrorMessage, type Tx } from "@/lib/db";
import type { Json } from "@/lib/db/types";
import { hitRateLimit, type LimitName } from "@/lib/security/rate-limit";
import { commentSchema, publishSchema, reportSchema, type CommentInput, type PublishInput, type ReportInput } from "@/lib/validation/community";
import { listOpenChallenges } from "@/lib/data/community";
import type { MutationResult } from "./types";

/*
 * Community writes. Each action re-authenticates (redirecting to sign-in when needed),
 * rate-limits per user, and writes as the `authenticated` role: RLS decides what may be
 * liked, commented on, followed or published, and triggers keep counters and notifications.
 */

const id = z.uuid();

async function run<T>(
  t: Dictionary,
  limit: LimitName | null,
  fn: (tx: Tx, userId: string) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const user = await requireUser();
  // Rate-limit before opening the write transaction: the limiter runs its own transaction,
  // and nesting one inside another deadlocks the single-connection embedded database.
  if (limit && !(await hitRateLimit(limit, user.id))) return { ok: false, error: t.community.slowDown };
  try {
    return { ok: true, value: await asUser(contextOf(user), (tx) => fn(tx, user.id)) };
  } catch (error) {
    unstable_rethrow(error);
    const message = pgErrorMessage(error);
    if (message.includes("collection_limit")) return { ok: false, error: t.collections.limit };
    if (message.includes("collection_full")) return { ok: false, error: t.collections.full };
    if (message.includes("pin_limit")) return { ok: false, error: t.community.pinLimit };
    if (message.includes("challenge_closed")) return { ok: false, error: t.challenges.closed };
    if (message.includes("challenge_kind")) return { ok: false, error: t.challenges.wrongKind };
    if (message.includes("community_posts_one_entry")) return { ok: false, error: t.challenges.alreadyEntered };
    if (pgErrorCode(error) === "23505") return { ok: false, error: t.community.alreadyDone };
    if (pgErrorCode(error) === "42501" || message.includes("row-level security")) return { ok: false, error: t.community.notAvailable };
    console.error("[community]", pgErrorCode(error) ?? message);
    return { ok: false, error: t.actions.saveFailed };
  }
}

/** Like or unlike; returns the new state and count. */
export async function togglePromptLike(templateId: string, like: boolean): Promise<MutationResult<{ liked: boolean; count: number }>> {
  const { t } = await getActionT();
  if (!id.safeParse(templateId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, "likePerUser", async (tx, userId) => {
    if (like) await tx.query("insert into public.prompt_likes (template_id) values ($1) on conflict do nothing", [templateId]);
    else await tx.query("delete from public.prompt_likes where template_id = $1 and user_id = $2", [templateId, userId]);
    return one<{ like_count: number }>(tx, "select like_count from public.prompt_templates where id = $1", [templateId]);
  });
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  return { ok: true, data: { liked: like, count: r.value.like_count } };
}

export async function togglePostLike(postId: string, like: boolean): Promise<MutationResult<{ liked: boolean; count: number }>> {
  const { t } = await getActionT();
  if (!id.safeParse(postId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, "likePerUser", async (tx, userId) => {
    if (like) await tx.query("insert into public.post_likes (post_id) values ($1) on conflict do nothing", [postId]);
    else await tx.query("delete from public.post_likes where post_id = $1 and user_id = $2", [postId, userId]);
    return one<{ like_count: number }>(tx, "select like_count from public.community_posts where id = $1", [postId]);
  });
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  return { ok: true, data: { liked: like, count: r.value.like_count } };
}

/** Copy a shared template into the viewer's private library. */
export async function forkPrompt(templateId: string): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  if (!id.safeParse(templateId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, "likePerUser", (tx, userId) =>
    one<{ id: string }>(
      tx,
      `insert into public.prompt_templates (user_id, title, description, category, template, variables, language, tags, visibility, source_template_id)
       select $2, left(title, 120), description, category, template, variables, language, tags, 'private', id
         from public.prompt_templates
        where id = $1 and visibility in ('public', 'system') and hidden_at is null
       returning id`,
      [templateId, userId],
    ),
  );
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: r.value };
}

export async function addComment(input: CommentInput): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.community.commentInvalid };
  const r = await run(t, "commentPerUser", (tx) =>
    one<{ id: string }>(tx, "insert into public.comments (target_type, target_id, body) values ($1, $2, $3) returning id", [
      parsed.data.targetType,
      parsed.data.targetId,
      parsed.data.body,
    ]),
  );
  if (!r.ok) return r;
  refresh();
  return { ok: true, data: r.value! };
}

export async function deleteComment(commentId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!id.safeParse(commentId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, null, async (tx, userId) => (await tx.query("delete from public.comments where id = $1 and user_id = $2", [commentId, userId])).rowCount);
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: undefined };
}

export async function toggleFollow(userId: string, follow: boolean): Promise<MutationResult<{ following: boolean }>> {
  const { t } = await getActionT();
  if (!id.safeParse(userId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, "followPerUser", async (tx, me) => {
    if (me === userId) throw Object.assign(new Error("self"), { code: "42501" });
    if (follow) await tx.query("insert into public.follows (followee_id) values ($1) on conflict do nothing", [userId]);
    else await tx.query("delete from public.follows where follower_id = $1 and followee_id = $2", [me, userId]);
  });
  if (!r.ok) return r;
  refresh();
  return { ok: true, data: { following: follow } };
}

/** Open challenges for the publish dialog. */
export async function loadOpenChallenges(): Promise<MutationResult<{ id: string; title: string; kind: string; ends_at: string }[]>> {
  const { locale } = await getActionT();
  await requireUser();
  return { ok: true, data: await listOpenChallenges(locale) };
}

/** Publish a snapshot of one of your own generations to the community showcase. */
export async function publishAsset(input: PublishInput): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  const parsed = publishSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.community.publishInvalid };
  const r = await run(t, "publishPerUser", async (tx, userId) => {
    const asset = await one<{ asset_type: string; title: string; content: Json }>(
      tx,
      "select asset_type, title, content from public.generated_assets where id = $1 and user_id = $2",
      [parsed.data.assetId, userId],
    );
    if (!asset || !["campaign", "visual_prompt", "scene_3d"].includes(asset.asset_type)) return null;
    return one<{ id: string }>(
      tx,
      `insert into public.community_posts (source_asset_id, kind, title, caption, content, tags, challenge_id)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7) returning id`,
      [
        parsed.data.assetId,
        asset.asset_type,
        asset.title.slice(0, 160),
        parsed.data.caption ?? null,
        JSON.stringify(asset.content),
        parsed.data.tags,
        parsed.data.challengeId ?? null,
      ],
    );
  });
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: r.value };
}

/** Pin or unpin one of your posts on your profile (max three, enforced by the database). */
export async function setPostPinned(postId: string, pinned: boolean): Promise<MutationResult<{ pinned: boolean }>> {
  const { t } = await getActionT();
  if (!id.safeParse(postId).success || typeof pinned !== "boolean") return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, null, async (tx, userId) => (await tx.query("update public.community_posts set pinned = $1 where id = $2 and user_id = $3", [pinned, postId, userId])).rowCount);
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: { pinned } };
}

export async function deletePost(postId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!id.safeParse(postId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, null, async (tx, userId) => (await tx.query("delete from public.community_posts where id = $1 and user_id = $2", [postId, userId])).rowCount);
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: undefined };
}

export async function reportContent(input: ReportInput): Promise<MutationResult> {
  const { t } = await getActionT();
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.community.reportInvalid };
  const r = await run(t, "reportPerUser", (tx) =>
    tx.query("insert into public.reports (target_type, target_id, reason, details) values ($1, $2, $3, $4)", [
      parsed.data.targetType,
      parsed.data.targetId,
      parsed.data.reason,
      parsed.data.details ?? null,
    ]),
  );
  // Reporting the same thing twice is fine from the user's point of view.
  if (!r.ok && r.error !== t.community.alreadyDone) return r;
  return { ok: true, data: undefined };
}

export async function markNotificationsRead(): Promise<MutationResult> {
  const { t } = await getActionT();
  const r = await run(t, null, (tx, userId) => tx.query("update public.notifications set read_at = now() where user_id = $1 and read_at is null", [userId]));
  if (!r.ok) return r;
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- collections

const collectionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null)),
  isPublic: z.boolean().default(false),
});

export async function createCollection(input: z.input<typeof collectionSchema>): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  const parsed = collectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.collections.invalid };
  const r = await run(t, "likePerUser", (tx) =>
    one<{ id: string }>(tx, "insert into public.collections (title, description, is_public) values ($1, $2, $3) returning id", [
      parsed.data.title,
      parsed.data.description,
      parsed.data.isPublic,
    ]),
  );
  if (!r.ok) return r;
  refresh();
  return { ok: true, data: r.value! };
}

export async function updateCollection(collectionId: string, input: z.input<typeof collectionSchema>): Promise<MutationResult> {
  const { t } = await getActionT();
  const parsed = collectionSchema.safeParse(input);
  if (!id.safeParse(collectionId).success || !parsed.success) return { ok: false, error: t.collections.invalid };
  const r = await run(t, null, async (tx, userId) =>
    (
      await tx.query("update public.collections set title = $1, description = $2, is_public = $3 where id = $4 and user_id = $5", [
        parsed.data.title,
        parsed.data.description,
        parsed.data.isPublic,
        collectionId,
        userId,
      ])
    ).rowCount,
  );
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteCollection(collectionId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!id.safeParse(collectionId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await run(t, null, async (tx, userId) => (await tx.query("delete from public.collections where id = $1 and user_id = $2", [collectionId, userId])).rowCount);
  if (!r.ok) return r;
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: undefined };
}

export async function setCollectionItem(
  collectionId: string,
  targetType: "prompt" | "post",
  targetId: string,
  add: boolean,
): Promise<MutationResult<{ added: boolean }>> {
  const { t } = await getActionT();
  if (!id.safeParse(collectionId).success || !id.safeParse(targetId).success || (targetType !== "prompt" && targetType !== "post")) {
    return { ok: false, error: t.actions.invalidItem };
  }
  const r = await run(t, "likePerUser", (tx) =>
    add
      ? tx.query("insert into public.collection_items (collection_id, target_type, target_id) values ($1, $2, $3) on conflict do nothing", [collectionId, targetType, targetId])
      : tx.query("delete from public.collection_items where collection_id = $1 and target_type = $2 and target_id = $3", [collectionId, targetType, targetId]),
  );
  if (!r.ok) return r;
  refresh();
  return { ok: true, data: { added: add } };
}

/** For the save dialog: the viewer's collections and whether each contains the item. */
export async function loadCollectionsFor(targetType: "prompt" | "post", targetId: string) {
  const { collectionsFor } = await import("@/lib/data/community");
  return collectionsFor(targetType, targetId);
}

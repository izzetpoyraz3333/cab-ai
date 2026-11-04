"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/session";
import { asService, one, pgErrorCode, pgErrorMessage, type Tx } from "@/lib/db";
import type { Json } from "@/lib/db/types";
import { clientIp, userAgent } from "@/lib/security/request";
import type { MutationResult } from "./types";

/*
 * Administrative mutations. Each one:
 *   1. verifies the admin role AND an aal2 (two-step verified) session on the server,
 *   2. for critical actions, requires the second factor within the last 15 minutes (step-up),
 *   3. validates input and writes in a single transaction together with
 *   4. an append-only audit entry carrying the request's IP and user agent.
 */

async function audit(tx: Tx, actorId: string, action: string, targetType: string, targetId: string, details: Record<string, Json> = {}) {
  const [ip, ua] = await Promise.all([clientIp(), userAgent()]);
  await tx.query(
    "insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details) values ($1, $2, $3, $4, $5::jsonb)",
    [actorId, action, targetType, targetId, JSON.stringify({ ...details, ip, user_agent: ua })],
  );
}

const userId = z.uuid();
const planId = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);

// ---------------------------------------------------------------- critical (step-up)

export async function setUserSuspended(targetId: string, suspended: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: `/admin/users/${targetId}` });
  if (!userId.safeParse(targetId).success) return { ok: false, error: t.actions.adminInvalid };
  if (targetId === actor.id) return { ok: false, error: t.actions.adminSelf };
  const changed = await asService(async (tx) => {
    const r = await tx.query("update public.profiles set is_suspended = $1 where id = $2", [suspended, targetId]);
    if (r.rowCount) await audit(tx, actor.id, suspended ? "user.suspend" : "user.unsuspend", "user", targetId);
    return r.rowCount > 0;
  });
  if (!changed) return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

/** Block or allow sign-in. Blocking also ends every session and suspends generation. */
export async function setUserBanned(targetId: string, banned: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: `/admin/users/${targetId}` });
  if (!userId.safeParse(targetId).success) return { ok: false, error: t.actions.adminInvalid };
  if (targetId === actor.id) return { ok: false, error: t.actions.adminSelf };
  const result = await asService(async (tx) => {
    const isAdmin = await one<{ x: boolean }>(tx, "select exists (select 1 from public.user_roles where user_id = $1 and role = 'admin') as x", [targetId]);
    if (isAdmin?.x && banned) return "admin" as const;
    const r = await tx.query("update auth.users set banned_until = case when $1 then 'infinity'::timestamptz end where id = $2", [banned, targetId]);
    if (!r.rowCount) return "missing" as const;
    await tx.query("update public.profiles set is_suspended = $1 where id = $2", [banned, targetId]);
    if (banned) await tx.query("delete from auth.sessions where user_id = $1", [targetId]);
    await audit(tx, actor.id, banned ? "user.block_sign_in" : "user.allow_sign_in", "user", targetId);
    return "ok" as const;
  });
  if (result === "admin") return { ok: false, error: t.actions.adminBlockAdmin };
  if (result === "missing") return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

/** Sign a user out of every device (e.g. suspected account takeover). */
export async function revokeUserSessions(targetId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: `/admin/users/${targetId}` });
  if (!userId.safeParse(targetId).success) return { ok: false, error: t.actions.adminInvalid };
  await asService(async (tx) => {
    const r = await tx.query("delete from auth.sessions where user_id = $1", [targetId]);
    await audit(tx, actor.id, "user.sessions_revoked", "user", targetId, { count: r.rowCount });
  });
  refresh();
  return { ok: true, data: undefined };
}

export async function setUserPlan(targetId: string, nextPlan: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: `/admin/users/${targetId}` });
  if (!userId.safeParse(targetId).success || !planId.safeParse(nextPlan).success) return { ok: false, error: t.actions.adminInvalid };
  try {
    const changed = await asService(async (tx) => {
      const before = await one<{ plan_id: string }>(tx, "select plan_id from public.profiles where id = $1", [targetId]);
      if (!before) return false;
      await tx.query("update public.profiles set plan_id = $1 where id = $2", [nextPlan, targetId]);
      await audit(tx, actor.id, "user.plan_change", "user", targetId, { from: before.plan_id, to: nextPlan });
      return true;
    });
    if (!changed) return { ok: false, error: t.actions.adminPlanFailed };
  } catch {
    return { ok: false, error: t.actions.adminPlanFailed };
  }
  refresh();
  return { ok: true, data: undefined };
}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export async function grantAdmin(email: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: "/admin/security" });
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: t.validation.emailInvalid };
  try {
    const result = await asService(async (tx) => {
      const target = await one<{ id: string }>(tx, "select id from auth.users where email = $1", [parsed.data]);
      if (!target) return "missing" as const;
      await tx.query("insert into public.user_roles (user_id, role, granted_by) values ($1, 'admin', $2)", [target.id, actor.id]);
      await audit(tx, actor.id, "role.grant_admin", "user", target.id);
      return "ok" as const;
    });
    if (result === "missing") return { ok: false, error: t.actions.adminNotFound };
  } catch (error) {
    return { ok: false, error: pgErrorCode(error) === "23505" ? t.actions.alreadyAdmin : t.actions.adminUpdateFailed };
  }
  refresh();
  return { ok: true, data: undefined };
}

export async function revokeAdmin(targetId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: "/admin/security" });
  if (!userId.safeParse(targetId).success) return { ok: false, error: t.actions.adminInvalid };
  if (targetId === actor.id) return { ok: false, error: t.actions.adminRevokeSelf };
  try {
    const removed = await asService(async (tx) => {
      const r = await tx.query("delete from public.user_roles where user_id = $1 and role = 'admin'", [targetId]);
      if (r.rowCount) await audit(tx, actor.id, "role.revoke_admin", "user", targetId);
      return r.rowCount > 0;
    });
    if (!removed) return { ok: false, error: t.actions.adminInvalid };
  } catch (error) {
    return { ok: false, error: pgErrorMessage(error).includes("last_admin") ? t.actions.lastAdmin : t.actions.adminUpdateFailed };
  }
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- configuration (aal2)

const planUpdate = z.object({
  monthly_credits: z.coerce.number().int().min(0).max(1_000_000),
  max_brands: z.coerce.number().int().min(0).max(10_000),
  max_projects: z.coerce.number().int().min(0).max(100_000),
});

export async function updatePlanLimits(id: string, input: z.input<typeof planUpdate>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ next: "/admin/plans" });
  const parsed = planUpdate.safeParse(input);
  if (!planId.safeParse(id).success || !parsed.success) return { ok: false, error: t.actions.adminNumbers };
  const v = parsed.data;
  const changed = await asService(async (tx) => {
    const before = await one<Record<string, number>>(tx, "select monthly_credits, max_brands, max_projects from public.plans where id = $1", [id]);
    if (!before) return false;
    await tx.query("update public.plans set monthly_credits = $1, max_brands = $2, max_projects = $3 where id = $4", [v.monthly_credits, v.max_brands, v.max_projects, id]);
    await audit(tx, actor.id, "plan.update", "plan", id, { before, after: v });
    return true;
  });
  if (!changed) return { ok: false, error: t.actions.adminPlanUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

const featureUpdate = z.object({
  credit_cost: z.coerce.number().int().min(0).max(100),
  enabled: z.boolean(),
});

export async function updateFeature(id: string, input: z.input<typeof featureUpdate>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ next: "/admin/plans" });
  const parsed = featureUpdate.safeParse(input);
  if (!planId.safeParse(id).success || !parsed.success) return { ok: false, error: t.actions.adminCost };
  const changed = await asService(async (tx) => {
    const before = await one<Record<string, unknown>>(tx, "select credit_cost, enabled from public.ai_features where id = $1", [id]);
    if (!before) return false;
    await tx.query("update public.ai_features set credit_cost = $1, enabled = $2 where id = $3", [parsed.data.credit_cost, parsed.data.enabled, id]);
    await audit(tx, actor.id, "feature.update", "feature", id, { before: before as Json, after: parsed.data });
    return true;
  });
  if (!changed) return { ok: false, error: t.actions.adminFeatureFailed };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- community moderation (step-up)

const MODERATED = {
  prompt: "public.prompt_templates",
  post: "public.community_posts",
  comment: "public.comments",
} as const;
const reportDecision = z.object({ reportId: z.uuid(), decision: z.enum(["hide", "dismiss"]) });
const moderationTarget = z.object({ targetType: z.enum(["prompt", "post", "comment"]), targetId: z.uuid() });

/**
 * Act on a report. "hide" removes the content from every public view (reversible) — or, for a
 * reported user, suspends the account — and closes every open report on the same target.
 */
export async function resolveReport(input: z.input<typeof reportDecision>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: "/admin/moderation" });
  const parsed = reportDecision.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.actions.adminInvalid };
  const done = await asService(async (tx) => {
    const report = await one<{ target_type: "prompt" | "post" | "comment" | "user"; target_id: string; status: string }>(
      tx,
      "select target_type, target_id, status from public.reports where id = $1 for update",
      [parsed.data.reportId],
    );
    if (!report || report.status !== "open") return false;
    if (parsed.data.decision === "hide") {
      if (report.target_type === "user") {
        if (report.target_id === actor.id) return false;
        await tx.query("update public.profiles set is_suspended = true where id = $1", [report.target_id]);
      } else {
        // Table names come from a fixed map, never from input.
        await tx.query(`update ${MODERATED[report.target_type]} set hidden_at = coalesce(hidden_at, now()) where id = $1`, [report.target_id]);
      }
    }
    await tx.query(
      "update public.reports set status = $1, resolved_by = $2, resolved_at = now() where target_type = $3 and target_id = $4 and status = 'open'",
      [parsed.data.decision === "hide" ? "actioned" : "dismissed", actor.id, report.target_type, report.target_id],
    );
    await audit(tx, actor.id, parsed.data.decision === "hide" ? "community.hide" : "community.dismiss", report.target_type, report.target_id, {
      report_id: parsed.data.reportId,
    });
    return true;
  });
  if (!done) return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

/** Undo a hide. */
export async function restoreContent(input: z.input<typeof moderationTarget>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: "/admin/moderation" });
  const parsed = moderationTarget.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.actions.adminInvalid };
  const changed = await asService(async (tx) => {
    const r = await tx.query(`update ${MODERATED[parsed.data.targetType]} set hidden_at = null where id = $1 and hidden_at is not null`, [parsed.data.targetId]);
    if (r.rowCount) await audit(tx, actor.id, "community.restore", parsed.data.targetType, parsed.data.targetId);
    return r.rowCount > 0;
  });
  if (!changed) return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- challenges

const challengeInput = z.object({
  titleEn: z.string().trim().min(3).max(100),
  titleTr: z.string().trim().min(3).max(100),
  bodyEn: z.string().trim().min(10).max(600),
  bodyTr: z.string().trim().min(10).max(600),
  kind: z.enum(["any", "campaign", "visual_prompt", "scene_3d"]),
  /** Calendar day (UTC) the challenge opens. */
  startsOn: z.iso.date(),
  days: z.coerce.number().int().min(1).max(60),
});

export async function createChallenge(input: z.input<typeof challengeInput>): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ next: "/admin/challenges" });
  const parsed = challengeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.actions.adminInvalid };
  const v = parsed.data;
  const created = await asService(async (tx) => {
    const row = await one<{ id: string }>(
      tx,
      `insert into public.challenges (title_en, title_tr, body_en, body_tr, kind, starts_at, ends_at, created_by)
       values ($1, $2, $3, $4, $5, $6::date, $6::date + make_interval(days => $7), $8) returning id`,
      [v.titleEn, v.titleTr, v.bodyEn, v.bodyTr, v.kind, v.startsOn, v.days, actor.id],
    );
    if (row) await audit(tx, actor.id, "challenge.create", "challenge", row.id, { title: v.titleEn, kind: v.kind, starts_on: v.startsOn, days: v.days });
    return row;
  });
  if (!created) return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: created };
}

/** Delete a challenge. Its entries stay published; they just leave the challenge. */
export async function deleteChallenge(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin({ fresh: true, next: "/admin/challenges" });
  if (!z.uuid().safeParse(id).success) return { ok: false, error: t.actions.adminInvalid };
  const removed = await asService(async (tx) => {
    const r = await tx.query<{ title_en: string }>("delete from public.challenges where id = $1 returning title_en", [id]);
    if (r.rowCount) await audit(tx, actor.id, "challenge.delete", "challenge", id, { title: r.rows[0].title_en });
    return r.rowCount > 0;
  });
  if (!removed) return { ok: false, error: t.actions.adminUpdateFailed };
  refresh();
  return { ok: true, data: undefined };
}

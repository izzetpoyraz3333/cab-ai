"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import type { MutationResult } from "./types";

/*
 * Administrative mutations. Each one verifies the admin role on the server, validates
 * input, writes with the service role, and records an audit log entry.
 */

async function audit(actorId: string, action: string, targetType: string, targetId: string, details: Record<string, Json>) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("admin_audit_logs")
    .insert({ actor_id: actorId, action, target_type: targetType, target_id: targetId, details });
  // An unaudited privileged change is a problem worth surfacing in logs.
  if (error) console.error("[admin] audit log insert failed", error.code);
}

const userId = z.uuid();

export async function setUserSuspended(targetId: string, suspended: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin();
  if (!userId.safeParse(targetId).success) return { ok: false, error: t.actions.adminInvalid };
  if (targetId === actor.id) return { ok: false, error: t.actions.adminSelf };
  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").update({ is_suspended: suspended }).eq("id", targetId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: t.actions.adminUpdateFailed };
  await audit(actor.id, suspended ? "user.suspend" : "user.unsuspend", "user", targetId, {});
  refresh();
  return { ok: true, data: undefined };
}

const planId = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);

export async function setUserPlan(targetId: string, nextPlan: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin();
  if (!userId.safeParse(targetId).success || !planId.safeParse(nextPlan).success) return { ok: false, error: t.actions.adminInvalid };
  const admin = createAdminClient();
  const { data: before } = await admin.from("profiles").select("plan_id").eq("id", targetId).maybeSingle();
  const { data, error } = await admin.from("profiles").update({ plan_id: nextPlan }).eq("id", targetId).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: t.actions.adminPlanFailed };
  await audit(actor.id, "user.plan_change", "user", targetId, { from: before?.plan_id ?? null, to: nextPlan });
  refresh();
  return { ok: true, data: undefined };
}

const planUpdate = z.object({
  monthly_credits: z.coerce.number().int().min(0).max(1_000_000),
  max_brands: z.coerce.number().int().min(0).max(10_000),
  max_projects: z.coerce.number().int().min(0).max(100_000),
});

export async function updatePlanLimits(id: string, input: z.input<typeof planUpdate>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin();
  const parsed = planUpdate.safeParse(input);
  if (!planId.safeParse(id).success || !parsed.success) return { ok: false, error: t.actions.adminNumbers };
  const admin = createAdminClient();
  const { data: before } = await admin.from("plans").select("monthly_credits, max_brands, max_projects").eq("id", id).maybeSingle();
  const { data, error } = await admin.from("plans").update(parsed.data).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: t.actions.adminPlanUpdateFailed };
  await audit(actor.id, "plan.update", "plan", id, { before: before ?? null, after: parsed.data });
  refresh();
  return { ok: true, data: undefined };
}

const featureUpdate = z.object({
  credit_cost: z.coerce.number().int().min(0).max(100),
  enabled: z.boolean(),
});

export async function updateFeature(id: string, input: z.input<typeof featureUpdate>): Promise<MutationResult> {
  const { t } = await getActionT();
  const actor = await requireAdmin();
  const parsed = featureUpdate.safeParse(input);
  if (!planId.safeParse(id).success || !parsed.success) return { ok: false, error: t.actions.adminCost };
  const admin = createAdminClient();
  const { data: before } = await admin.from("ai_features").select("credit_cost, enabled").eq("id", id).maybeSingle();
  const { data, error } = await admin.from("ai_features").update(parsed.data).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: t.actions.adminFeatureFailed };
  await audit(actor.id, "feature.update", "feature", id, { before: before ?? null, after: parsed.data });
  refresh();
  return { ok: true, data: undefined };
}

import "server-only";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { DataError, isUuid, paginated, parsePage, rangeFor, sanitizeSearch } from "./shared";

/*
 * Admin read models. Every function calls requireAdmin() *before* creating the
 * service-role client, so the privileged client is never reachable without a
 * server-verified admin session. Only metadata is returned — never generated
 * content, prompts, brand details or project titles.
 */

const summarySchema = z.object({
  total_jobs: z.coerce.number(),
  succeeded: z.coerce.number(),
  failed: z.coerce.number(),
  active_users: z.coerce.number(),
  credits_used: z.coerce.number(),
  by_feature: z.array(z.object({ feature: z.string(), jobs: z.coerce.number(), failed: z.coerce.number() })),
  by_error: z.array(z.object({ error_code: z.string().nullable(), count: z.coerce.number() })),
  daily: z.array(z.object({ day: z.string(), jobs: z.coerce.number() })),
});

export type UsageSummary = z.infer<typeof summarySchema>;

function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export async function getAdminUsageSummary(days = 30): Promise<UsageSummary> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("admin_usage_summary", { p_days: days });
  if (error) throw new DataError("admin.usage_summary", error);
  return summarySchema.parse(data);
}

export async function getAdminOverview() {
  await requireAdmin();
  const admin = createAdminClient();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [users, newUsers, suspended, projects, assets, recentFailures, summary] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("is_suspended", true),
    admin.from("projects").select("id", { count: "exact", head: true }),
    admin.from("generated_assets").select("id", { count: "exact", head: true }),
    admin
      .from("generation_jobs")
      .select("id, feature, provider, model, error_code, created_at")
      .eq("status", "failed")
      .order("created_at", { ascending: false })
      .limit(8),
    getAdminUsageSummary(30),
  ]);
  for (const r of [users, newUsers, suspended, projects, assets, recentFailures]) if (r.error) throw new DataError("admin.overview", r.error);
  return {
    users: users.count ?? 0,
    newUsers: newUsers.count ?? 0,
    suspended: suspended.count ?? 0,
    projects: projects.count ?? 0,
    assets: assets.count ?? 0,
    recentFailures: recentFailures.data ?? [],
    summary,
  };
}

export async function listUsersAdmin(params: { q?: string; page?: string }) {
  await requireAdmin();
  const admin = createAdminClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  let query = admin
    .from("profiles")
    .select("id, email, display_name, plan_id, is_suspended, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`email.ilike.%${q}%,display_name.ilike.%${q}%`);
  const { data, error, count } = await query;
  if (error) throw new DataError("admin.users", error);

  // Credits used this period for the visible page of users.
  const ids = data.map((u) => u.id);
  const usage = new Map<string, number>();
  if (ids.length) {
    const { data: ledger, error: ledgerError } = await admin
      .from("usage_ledger")
      .select("user_id, units")
      .in("user_id", ids)
      .eq("period", currentPeriod())
      .limit(10_000);
    if (ledgerError) throw new DataError("admin.users.usage", ledgerError);
    for (const row of ledger) usage.set(row.user_id, (usage.get(row.user_id) ?? 0) + row.units);
  }
  return paginated(
    data.map((u) => ({ ...u, creditsUsed: usage.get(u.id) ?? 0 })),
    count,
    page,
  );
}

export async function getUserAdmin(id: string) {
  await requireAdmin();
  if (!isUuid(id)) return null;
  const admin = createAdminClient();
  const [profile, roles, brands, projects, assets, jobs, ledger] = await Promise.all([
    admin.from("profiles").select("id, email, display_name, plan_id, is_suspended, locale, created_at").eq("id", id).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", id),
    admin.from("brands").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("projects").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("generated_assets").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin
      .from("generation_jobs")
      .select("id, feature, status, usage_units, error_code, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(15),
    admin.from("usage_ledger").select("units").eq("user_id", id).eq("period", currentPeriod()).limit(10_000),
  ]);
  if (profile.error) throw new DataError("admin.user", profile.error);
  if (!profile.data) return null;
  return {
    profile: profile.data,
    isAdmin: (roles.data ?? []).some((r) => r.role === "admin"),
    counts: { brands: brands.count ?? 0, projects: projects.count ?? 0, assets: assets.count ?? 0 },
    jobs: jobs.data ?? [],
    creditsUsed: (ledger.data ?? []).reduce((sum, r) => sum + r.units, 0),
  };
}

export async function getProjectStatsAdmin(params: { page?: string }) {
  await requireAdmin();
  const admin = createAdminClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  // Titles and descriptions are user content and deliberately not selected.
  const { data, error, count } = await admin
    .from("projects")
    .select("id, project_type, status, created_at, updated_at, user_id", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new DataError("admin.projects", error);

  const owners = [...new Set(data.map((p) => p.user_id))];
  const emails = new Map<string, string | null>();
  if (owners.length) {
    const { data: profiles } = await admin.from("profiles").select("id, email").in("id", owners);
    for (const p of profiles ?? []) emails.set(p.id, p.email);
  }

  const [active, archived] = await Promise.all([
    admin.from("projects").select("id", { count: "exact", head: true }).eq("status", "active"),
    admin.from("projects").select("id", { count: "exact", head: true }).eq("status", "archived"),
  ]);
  return {
    ...paginated(
      data.map((p) => ({ ...p, ownerEmail: emails.get(p.user_id) ?? null })),
      count,
      page,
    ),
    active: active.count ?? 0,
    archived: archived.count ?? 0,
  };
}

export async function getPlansAndFeatures() {
  await requireAdmin();
  const admin = createAdminClient();
  const [plans, features, planCounts] = await Promise.all([
    admin.from("plans").select("*").order("sort_order"),
    admin.from("ai_features").select("*").order("id"),
    admin.from("profiles").select("plan_id").limit(100_000),
  ]);
  if (plans.error) throw new DataError("admin.plans", plans.error);
  if (features.error) throw new DataError("admin.features", features.error);
  const members = new Map<string, number>();
  for (const p of planCounts.data ?? []) members.set(p.plan_id, (members.get(p.plan_id) ?? 0) + 1);
  return { plans: plans.data.map((p) => ({ ...p, members: members.get(p.id) ?? 0 })), features: features.data };
}

export async function getProviderHealth() {
  await requireAdmin();
  const admin = createAdminClient();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data, error } = await admin
    .from("generation_jobs")
    .select("provider, model, status, error_code, created_at, completed_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw new DataError("admin.provider_health", error);
  const total = data.length;
  const failed = data.filter((j) => j.status === "failed").length;
  const providerFailures = data.filter((j) => j.error_code?.startsWith("ai_")).length;
  const durations = data
    .filter((j) => j.status === "succeeded" && j.completed_at)
    .map((j) => new Date(j.completed_at!).getTime() - new Date(j.created_at).getTime())
    .sort((a, b) => a - b);
  const median = durations.length ? durations[Math.floor(durations.length / 2)] : null;
  const models = [...new Set(data.map((j) => j.model))];
  return { total, failed, providerFailures, medianMs: median, models, lastJobAt: data[0]?.created_at ?? null };
}

export async function getAuditLog(params: { page?: string }) {
  await requireAdmin();
  const admin = createAdminClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  const { data, error, count } = await admin
    .from("admin_audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new DataError("admin.audit", error);
  const actors = [...new Set(data.map((d) => d.actor_id).filter((v): v is string => Boolean(v)))];
  const emails = new Map<string, string | null>();
  if (actors.length) {
    const { data: profiles } = await admin.from("profiles").select("id, email").in("id", actors);
    for (const p of profiles ?? []) emails.set(p.id, p.email);
  }
  return paginated(
    data.map((d) => ({ ...d, actorEmail: d.actor_id ? (emails.get(d.actor_id) ?? null) : null })),
    count,
    page,
  );
}

export async function listContactMessages() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data, error } = await admin.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(20);
  if (error) throw new DataError("admin.contact", error);
  return data;
}

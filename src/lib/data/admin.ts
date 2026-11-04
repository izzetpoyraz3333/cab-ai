import "server-only";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { asService, many, one, type Tx } from "@/lib/db";
import type { AdminAuditLogRow, AIFeatureRow, ChallengeRow, ContactMessageRow, PlanRow } from "@/lib/db/types";
import { isUuid, PAGE_SIZE, paginated, parsePage, rangeFor, sanitizeSearch } from "./shared";

/*
 * Admin read models. Every function calls requireAdmin() (admin role + aal2 session)
 * *before* any trusted query runs. Only metadata is returned — never generated content,
 * prompts, brand details, project titles, password hashes, tokens or MFA secrets.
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

const n = async (tx: Tx, sql: string, params: unknown[] = []) => (await tx.query<{ n: number }>(sql, params)).rows[0]?.n ?? 0;

async function admin<T>(fn: (tx: Tx) => Promise<T>, next = "/admin") {
  await requireAdmin({ next });
  return asService(fn);
}

export async function getAdminUsageSummary(days = 30): Promise<UsageSummary> {
  return admin(async (tx) => summarySchema.parse((await tx.query<{ s: unknown }>("select public.admin_usage_summary($1) as s", [days])).rows[0]?.s));
}

export async function getAdminOverview() {
  const summary = await getAdminUsageSummary(30);
  return admin(async (tx) => {
    const [users, newUsers, suspended, projects, assets, recentFailures] = await Promise.all([
      n(tx, "select count(*)::int as n from public.profiles"),
      n(tx, "select count(*)::int as n from public.profiles where created_at >= now() - interval '7 days'"),
      n(tx, "select count(*)::int as n from public.profiles where is_suspended"),
      n(tx, "select count(*)::int as n from public.projects"),
      n(tx, "select count(*)::int as n from public.generated_assets"),
      many<{ id: string; feature: string; provider: string; model: string; error_code: string | null; created_at: string }>(
        tx,
        "select id, feature, provider, model, error_code, created_at from public.generation_jobs where status = 'failed' order by created_at desc limit 8",
      ),
    ]);
    return { users, newUsers, suspended, projects, assets, recentFailures, summary };
  });
}

export async function listUsersAdmin(params: { q?: string; page?: string }) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  const q = sanitizeSearch(params.q);
  return admin(async (tx) => {
    const where = q ? "where p.email ilike $1 or p.display_name ilike $1" : "";
    const args = q ? [`%${q}%`] : [];
    const [items, total] = await Promise.all([
      many<{ id: string; email: string | null; display_name: string | null; plan_id: string; is_suspended: boolean; created_at: string; creditsUsed: number }>(
        tx,
        `select p.id, p.email, p.display_name, p.plan_id, p.is_suspended, p.created_at,
                coalesce((select sum(l.units) from public.usage_ledger l where l.user_id = p.id and l.period = public.current_usage_period()), 0)::int as "creditsUsed"
           from public.profiles p ${where} order by p.created_at desc limit ${PAGE_SIZE} offset ${from}`,
        args,
      ),
      n(tx, `select count(*)::int as n from public.profiles p ${where}`, args),
    ]);
    return paginated(items, total, page);
  }, "/admin/users");
}

export async function getUserAdmin(id: string) {
  if (!isUuid(id)) return null;
  return admin(async (tx) => {
    const profile = await one<{ id: string; email: string | null; display_name: string | null; plan_id: string; is_suspended: boolean; locale: string; created_at: string }>(
      tx,
      "select id, email, display_name, plan_id, is_suspended, locale, created_at from public.profiles where id = $1",
      [id],
    );
    if (!profile) return null;
    const [isAdmin, brands, projects, assets, jobs, creditsUsed] = await Promise.all([
      one<{ x: boolean }>(tx, "select exists (select 1 from public.user_roles where user_id = $1 and role = 'admin') as x", [id]),
      n(tx, "select count(*)::int as n from public.brands where user_id = $1", [id]),
      n(tx, "select count(*)::int as n from public.projects where user_id = $1", [id]),
      n(tx, "select count(*)::int as n from public.generated_assets where user_id = $1", [id]),
      many<{ id: string; feature: string; status: string; usage_units: number; error_code: string | null; created_at: string }>(
        tx,
        "select id, feature, status, usage_units, error_code, created_at from public.generation_jobs where user_id = $1 order by created_at desc limit 15",
        [id],
      ),
      n(tx, "select coalesce(sum(units), 0)::int as n from public.usage_ledger where user_id = $1 and period = public.current_usage_period()", [id]),
    ]);
    return { profile, isAdmin: isAdmin?.x ?? false, counts: { brands, projects, assets }, jobs, creditsUsed };
  }, `/admin/users/${id}`);
}

/** Auth-level facts (provider, last sign-in, ban, MFA, active sessions). No secrets. */
export async function getUserAuthInfo(id: string) {
  if (!isUuid(id)) return null;
  return admin(async (tx) => {
    const u = await one<{ last_sign_in_at: string | null; email_verified_at: string | null; banned: boolean; has_password: boolean; mfa: boolean; providers: string[] }>(
      tx,
      `select u.last_sign_in_at, u.email_verified_at,
              (u.banned_until is not null and u.banned_until > now()) as banned,
              (u.password_hash is not null) as has_password,
              exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') as mfa,
              coalesce((select array_agg(i.provider) from auth.identities i where i.user_id = u.id), '{}') as providers
         from auth.users u where u.id = $1`,
      [id],
    );
    if (!u) return null;
    const sessions = await many<{ created_at: string; last_seen_at: string; ip: string | null; user_agent: string | null; aal: string }>(
      tx,
      "select created_at, last_seen_at, ip, user_agent, aal from auth.sessions where user_id = $1 and expires_at > now() order by last_seen_at desc limit 10",
      [id],
    );
    return {
      providers: [...(u.has_password ? ["email"] : []), ...u.providers],
      lastSignInAt: u.last_sign_in_at,
      emailConfirmedAt: u.email_verified_at,
      banned: u.banned,
      mfa: u.mfa,
      sessions,
    };
  }, `/admin/users/${id}`);
}

export async function getProjectStatsAdmin(params: { page?: string }) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  return admin(async (tx) => {
    // Titles and descriptions are user content and deliberately not selected.
    const [items, total, active, archived] = await Promise.all([
      many<{ id: string; project_type: "campaign" | "social" | "visual" | "brand" | "other"; status: string; created_at: string; updated_at: string; user_id: string; ownerEmail: string | null }>(
        tx,
        `select p.id, p.project_type, p.status, p.created_at, p.updated_at, p.user_id, pr.email as "ownerEmail"
           from public.projects p left join public.profiles pr on pr.id = p.user_id
          order by p.created_at desc limit ${PAGE_SIZE} offset ${from}`,
      ),
      n(tx, "select count(*)::int as n from public.projects"),
      n(tx, "select count(*)::int as n from public.projects where status = 'active'"),
      n(tx, "select count(*)::int as n from public.projects where status = 'archived'"),
    ]);
    return { ...paginated(items, total, page), active, archived };
  }, "/admin/projects");
}

export async function getPlansAndFeatures() {
  return admin(async (tx) => {
    const [plans, features] = await Promise.all([
      many<PlanRow & { members: number }>(
        tx,
        "select p.*, (select count(*)::int from public.profiles pr where pr.plan_id = p.id) as members from public.plans p order by sort_order",
      ),
      many<AIFeatureRow>(tx, "select * from public.ai_features order by id"),
    ]);
    return { plans, features };
  }, "/admin/plans");
}

export async function getProviderHealth() {
  return admin(async (tx) => {
    const rows = await many<{ model: string; status: string; error_code: string | null; created_at: string; completed_at: string | null }>(
      tx,
      "select model, status, error_code, created_at, completed_at from public.generation_jobs where created_at >= now() - interval '24 hours' order by created_at desc limit 2000",
    );
    const durations = rows
      .filter((j) => j.status === "succeeded" && j.completed_at)
      .map((j) => new Date(j.completed_at!).getTime() - new Date(j.created_at).getTime())
      .sort((a, b) => a - b);
    return {
      total: rows.length,
      failed: rows.filter((j) => j.status === "failed").length,
      providerFailures: rows.filter((j) => j.error_code?.startsWith("ai_")).length,
      medianMs: durations.length ? durations[Math.floor(durations.length / 2)] : null,
      models: [...new Set(rows.map((j) => j.model))],
      lastJobAt: rows[0]?.created_at ?? null,
    };
  }, "/admin/ai-providers");
}

export async function getAuditLog(params: { page?: string }) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  return admin(async (tx) => {
    const [items, total] = await Promise.all([
      many<AdminAuditLogRow & { actorEmail: string | null }>(
        tx,
        `select l.*, p.email as "actorEmail" from public.admin_audit_logs l left join public.profiles p on p.id = l.actor_id
          order by l.created_at desc limit ${PAGE_SIZE} offset ${from}`,
      ),
      n(tx, "select count(*)::int as n from public.admin_audit_logs"),
    ]);
    return paginated(items, total, page);
  }, "/admin/system");
}

export async function listContactMessages() {
  return admin((tx) => many<ContactMessageRow>(tx, "select * from public.contact_messages order by created_at desc limit 20"), "/admin/system");
}

// ---------------------------------------------------------------- security

const SECURITY_ACTIONS = [
  "role.grant_admin",
  "role.revoke_admin",
  "user.block_sign_in",
  "user.allow_sign_in",
  "user.suspend",
  "user.unsuspend",
  "user.sessions_revoked",
  "admin.mfa_verified",
  "user.mfa_disabled",
  "user.mfa_recovery_code_used",
];

export async function getSecurityOverview() {
  return admin(async (tx) => {
    const [admins, events] = await Promise.all([
      many<{ user_id: string; granted_at: string; granted_by: string | null; email: string | null; mfa: boolean }>(
        tx,
        `select r.user_id, r.granted_at, r.granted_by, p.email,
                exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status = 'verified') as mfa
           from public.user_roles r left join public.profiles p on p.id = r.user_id
          where r.role = 'admin' order by r.granted_at`,
      ),
      many<{ id: number; actor_id: string | null; action: string; target_id: string | null; details: unknown; created_at: string; actorEmail: string | null }>(
        tx,
        `select l.id, l.actor_id, l.action, l.target_id, l.details, l.created_at, p.email as "actorEmail"
           from public.admin_audit_logs l left join public.profiles p on p.id = l.actor_id
          where l.action = any($1) order by l.created_at desc limit 25`,
        [SECURITY_ACTIONS],
      ),
    ]);
    return { admins, events };
  }, "/admin/security");
}

// ---------------------------------------------------------------- community moderation

export type ModerationReport = {
  id: string;
  target_type: "prompt" | "post" | "comment" | "user";
  target_id: string;
  reason: string;
  details: string | null;
  created_at: string;
  reporter: string | null;
  report_count: number;
  preview: string | null;
  author: string | null;
};

export async function listOpenReports(): Promise<ModerationReport[]> {
  return admin(
    (tx) =>
      many<ModerationReport>(
        tx,
        `select r.id, r.target_type, r.target_id, r.reason, r.details, r.created_at, rp.username as reporter,
                (select count(*) from public.reports x where x.target_type = r.target_type and x.target_id = r.target_id and x.status = 'open')::int as report_count,
                case r.target_type
                  when 'prompt' then (select t.title || ' — ' || left(t.template, 200) from public.prompt_templates t where t.id = r.target_id)
                  when 'post' then (select p.title || coalesce(' — ' || p.caption, '') from public.community_posts p where p.id = r.target_id)
                  when 'comment' then (select left(c.body, 300) from public.comments c where c.id = r.target_id)
                  when 'user' then (select coalesce(pr.display_name, pr.username) || coalesce(' — ' || pr.bio, '') from public.profiles pr where pr.id = r.target_id)
                end as preview,
                case r.target_type
                  when 'prompt' then (select pa.username from public.prompt_templates t join public.profiles pa on pa.id = t.user_id where t.id = r.target_id)
                  when 'post' then (select pa.username from public.community_posts p join public.profiles pa on pa.id = p.user_id where p.id = r.target_id)
                  when 'comment' then (select pa.username from public.comments c join public.profiles pa on pa.id = c.user_id where c.id = r.target_id)
                  when 'user' then (select pa.username from public.profiles pa where pa.id = r.target_id)
                end as author
           from public.reports r
           left join public.profiles rp on rp.id = r.reporter_id
          where r.status = 'open'
            and r.id = (select min(y.id::text)::uuid from public.reports y where y.target_type = r.target_type and y.target_id = r.target_id and y.status = 'open')
          order by report_count desc, r.created_at asc
          limit 100`,
      ),
    "/admin/moderation",
  );
}

export type HiddenItem = { target_type: "prompt" | "post" | "comment"; id: string; title: string; author: string | null; hidden_at: string };

export async function listHiddenContent(): Promise<HiddenItem[]> {
  return admin(
    (tx) =>
      many<HiddenItem>(
        tx,
        `select * from (
           select 'prompt' as target_type, t.id, t.title, p.username as author, t.hidden_at from public.prompt_templates t left join public.profiles p on p.id = t.user_id where t.hidden_at is not null
           union all
           select 'post', c.id, c.title, p.username, c.hidden_at from public.community_posts c left join public.profiles p on p.id = c.user_id where c.hidden_at is not null
           union all
           select 'comment', m.id, left(m.body, 120), p.username, m.hidden_at from public.comments m left join public.profiles p on p.id = m.user_id where m.hidden_at is not null
         ) h order by hidden_at desc limit 100`,
      ),
    "/admin/moderation",
  );
}

export type AdminChallenge = ChallengeRow & { entries: number; status: "open" | "upcoming" | "ended" };

export async function listChallengesForAdmin(): Promise<AdminChallenge[]> {
  return admin(
    (tx) =>
      many<AdminChallenge>(
        tx,
        `select ch.*,
                case when now() < ch.starts_at then 'upcoming' when now() >= ch.ends_at then 'ended' else 'open' end as status,
                (select count(*) from public.community_posts p where p.challenge_id = ch.id)::int as entries
           from public.challenges ch order by ch.starts_at desc limit 100`,
      ),
    "/admin/challenges",
  );
}

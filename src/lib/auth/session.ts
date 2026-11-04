import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { asService, asUser, type RequestContext, type Tx } from "@/lib/db";
import { sha256Hex } from "@/lib/security/crypto";
import { readSessionToken, SESSION_IDLE_SECONDS } from "./sessions";

export type SessionUser = {
  id: string;
  sessionId: string;
  email: string;
  displayName: string | null;
  planId: string;
  isSuspended: boolean;
  isAdmin: boolean;
  emailVerified: boolean;
  /** Authenticator assurance level of this session: aal2 = second factor verified. */
  aal: "aal1" | "aal2";
  /** The account has a verified second factor. */
  mfaEnrolled: boolean;
  /** Enrolled but this session hasn't passed the second factor yet. */
  mfaPending: boolean;
  /** Unix seconds of the most recent second-factor verification in this session. */
  lastMfaAt: number | null;
};

/** Admin sessions must re-verify the second factor this often for critical actions. */
export const ADMIN_STEP_UP_SECONDS = 15 * 60;

type SessionRow = {
  session_id: string;
  aal: "aal1" | "aal2";
  mfa_verified_at: string | null;
  last_seen_at: string;
  user_id: string;
  email: string;
  email_verified_at: string | null;
  display_name: string | null;
  plan_id: string | null;
  is_suspended: boolean | null;
  is_admin: boolean;
  mfa_enrolled: boolean;
};

/**
 * Data Access Layer entry point: resolves the session cookie to a user. One indexed
 * lookup checks the token hash, expiry, idle timeout and bans. Deduplicated per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Always touch the request so auth state is never baked into a prerendered page, and wait
  // for the real request: session state is never part of a prerender or a runtime prefetch.
  await cookies();
  await connection();
  const token = await readSessionToken();
  if (!token) return null;

  const row = await asService(async (tx) => {
    const r = await tx.query<SessionRow>(
      `select s.id as session_id, s.aal, s.mfa_verified_at, s.last_seen_at,
              u.id as user_id, u.email, u.email_verified_at,
              p.display_name, p.plan_id, p.is_suspended,
              exists (select 1 from public.user_roles r where r.user_id = u.id and r.role = 'admin') as is_admin,
              exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') as mfa_enrolled
         from auth.sessions s
         join auth.users u on u.id = s.user_id
         left join public.profiles p on p.id = u.id
        where s.id = $1
          and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(secs => $2)
          and (u.banned_until is null or u.banned_until <= now())`,
      [sha256Hex(token), SESSION_IDLE_SECONDS],
    );
    const found = r.rows[0];
    // Sliding idle timeout, written at most every 5 minutes.
    if (found) {
      await tx.query("update auth.sessions set last_seen_at = now() where id = $1 and last_seen_at < now() - interval '5 minutes'", [found.session_id]);
    }
    return found ?? null;
  });
  if (!row) return null;

  const mfaPending = row.mfa_enrolled && row.aal !== "aal2";
  return {
    id: row.user_id,
    sessionId: row.session_id,
    email: row.email,
    displayName: row.display_name,
    planId: row.plan_id ?? "free",
    isSuspended: row.is_suspended ?? false,
    isAdmin: row.is_admin,
    emailVerified: row.email_verified_at !== null,
    aal: row.aal,
    mfaEnrolled: row.mfa_enrolled,
    mfaPending,
    lastMfaAt: row.mfa_verified_at ? Math.floor(new Date(row.mfa_verified_at).getTime() / 1000) : null,
  };
});

export function contextOf(user: Pick<SessionUser, "id" | "aal">): RequestContext {
  return { userId: user.id, aal: user.aal };
}

/** Signed-in user whose session satisfies their own MFA setting. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  // Data is also blocked by RLS for aal1 sessions of enrolled users; this sends them to verify.
  if (user.mfaPending) redirect("/mfa");
  return user;
}

/** Run `fn` under RLS as the signed-in user. */
export async function withUser<T>(fn: (tx: Tx, user: SessionUser) => Promise<T>): Promise<T> {
  const user = await requireUser();
  return asUser(contextOf(user), (tx) => fn(tx, user));
}

/**
 * Server-verified admin check. Hiding links in the UI is not authorization — this is.
 * Admins always need an aal2 session; `fresh` additionally requires a second-factor
 * check within the last 15 minutes (step-up for critical actions).
 */
export async function requireAdmin({ fresh = false, next = "/admin" }: { fresh?: boolean; next?: string } = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.isAdmin) redirect("/forbidden");
  if (user.aal !== "aal2") redirect(`/mfa?next=${encodeURIComponent(next)}`);
  if (fresh && !isFreshMfa(user)) redirect(`/mfa?next=${encodeURIComponent(next)}&stepup=1`);
  return user;
}

export function isFreshMfa(user: Pick<SessionUser, "lastMfaAt">, now = Date.now()) {
  return user.lastMfaAt !== null && now / 1000 - user.lastMfaAt <= ADMIN_STEP_UP_SECONDS;
}

export function displayNameFor(user: Pick<SessionUser, "displayName" | "email">) {
  return user.displayName ?? user.email.split("@")[0] ?? "there";
}

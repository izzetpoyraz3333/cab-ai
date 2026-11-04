import "server-only";
import { after } from "next/server";
import { noteSignIn } from "./devices";
import { cookies } from "next/headers";
import { asService } from "@/lib/db";
import { publicEnv } from "@/lib/env/public";
import { randomToken, sha256Hex } from "@/lib/security/crypto";
import { clientIp, userAgent } from "@/lib/security/request";

/*
 * Server-side sessions.
 *   - The browser holds a 256-bit random token in an httpOnly, SameSite=Lax cookie
 *     (`__Host-` prefixed and Secure over HTTPS, so it can't be set by subdomains or read by JS).
 *   - The database stores only SHA-256(token): a database leak doesn't leak sessions.
 *   - Absolute lifetime 30 days, idle timeout 7 days; revocable per session or per user.
 *   - Tokens rotate whenever privileges change (sign-in, second-factor verification).
 */

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_IDLE_SECONDS = 7 * 24 * 60 * 60;

const secureCookies = publicEnv.siteUrl.startsWith("https://");
export const SESSION_COOKIE = secureCookies ? "__Host-vyra_session" : "vyra_session";
/** Both names, for the proxy's optimistic cookie check. */
export const SESSION_COOKIE_NAMES = ["__Host-vyra_session", "vyra_session"] as const;

export async function readSessionToken(): Promise<string | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return value && /^[A-Za-z0-9_-]{40,60}$/.test(value) ? value : null;
}

async function writeCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    priority: "high",
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Create a new session for `userId` and set the cookie. Removes the caller's previous session. */
export async function startSession(userId: string, { aal = "aal1" }: { aal?: "aal1" | "aal2" } = {}) {
  const previous = await readSessionToken();
  const token = randomToken(32);
  const [ip, ua] = await Promise.all([clientIp(), userAgent()]);
  await asService(async (tx) => {
    if (previous) await tx.query("delete from auth.sessions where id = $1", [sha256Hex(previous)]);
    // Opportunistic cleanup keeps the table small.
    await tx.query("delete from auth.sessions where user_id = $1 and (expires_at < now() or last_seen_at < now() - make_interval(secs => $2))", [
      userId,
      SESSION_IDLE_SECONDS,
    ]);
    await tx.query(
      `insert into auth.sessions (id, user_id, aal, mfa_verified_at, expires_at, ip, user_agent)
       values ($1, $2, $3, case when $3 = 'aal2' then now() end, now() + make_interval(secs => $4), $5, $6)`,
      [sha256Hex(token), userId, aal, SESSION_TTL_SECONDS, ip, ua],
    );
    await tx.query("update auth.users set last_sign_in_at = now() where id = $1", [userId]);
  });
  await writeCookie(token);
  // New-device alert after the response is sent, so a slow mail server never delays sign-in.
  after(() => noteSignIn(userId, ip, ua));
}

/** Upgrade the current session to aal2 after a second-factor check, rotating the token. */
export async function elevateSession(sessionId: string) {
  const token = randomToken(32);
  const updated = await asService(async (tx) => {
    const r = await tx.query(
      "update auth.sessions set id = $1, aal = 'aal2', mfa_verified_at = now(), last_seen_at = now() where id = $2 returning user_id",
      [sha256Hex(token), sessionId],
    );
    return r.rowCount > 0;
  });
  if (updated) await writeCookie(token);
  return updated;
}

export async function endSession() {
  const token = await readSessionToken();
  if (token) await asService((tx) => tx.query("delete from auth.sessions where id = $1", [sha256Hex(token)]));
  await clearSessionCookie();
}

export async function endAllSessions(userId: string, exceptSessionId?: string) {
  await asService((tx) =>
    exceptSessionId
      ? tx.query("delete from auth.sessions where user_id = $1 and id <> $2", [userId, exceptSessionId])
      : tx.query("delete from auth.sessions where user_id = $1", [userId]),
  );
}

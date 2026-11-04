import "server-only";
import { asService, pgErrorCode, type Tx } from "@/lib/db";
import { dummyPasswordHash, hashPassword, randomToken, sha256Hex, verifyPassword } from "@/lib/security/crypto";
import { consumeEmailCode } from "./email-codes";

/*
 * Account operations. All run with the service role because they act before (or while
 * establishing) an authenticated session; inputs are already validated by Zod.
 */

export type TokenPurpose = "email_verification" | "password_reset";
const TOKEN_TTL: Record<TokenPurpose, number> = { email_verification: 24 * 3600, password_reset: 3600 };

export type NewAccount = { email: string; password: string; displayName: string; locale: string };

/** Returns the new user id, or null if the email is already registered. */
export async function createPasswordAccount(input: NewAccount): Promise<string | null> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await asService(async (tx) => {
      const r = await tx.query<{ id: string }>(
        "insert into auth.users (email, password_hash, raw_user_meta_data) values ($1, $2, $3::jsonb) returning id",
        [input.email, passwordHash, JSON.stringify({ display_name: input.displayName, locale: input.locale })],
      );
      return r.rows[0].id;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") return null;
    throw error;
  }
}

export type LoginResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "invalid" | "unverified" | "banned" };

/** Constant-time-ish credential check: an unknown email still costs one scrypt verification. */
export async function verifyCredentials(email: string, password: string): Promise<LoginResult> {
  const user = await asService(async (tx) => {
    const r = await tx.query<{ id: string; password_hash: string | null; email_verified_at: string | null; banned: boolean }>(
      "select id, password_hash, email_verified_at, (banned_until is not null and banned_until > now()) as banned from auth.users where email = $1",
      [email],
    );
    return r.rows[0] ?? null;
  });
  const ok = await verifyPassword(password, user?.password_hash ?? (await dummyPasswordHash()));
  if (!user || !user.password_hash || !ok) return { ok: false, reason: "invalid" };
  if (user.banned) return { ok: false, reason: "banned" };
  if (!user.email_verified_at) return { ok: false, reason: "unverified" };
  return { ok: true, userId: user.id };
}

/** Issue a single-use token; previous unused tokens of the same purpose are invalidated. */
export async function issueToken(userId: string, purpose: TokenPurpose): Promise<string> {
  const token = randomToken(32);
  await asService(async (tx) => {
    await tx.query("delete from auth.one_time_tokens where user_id = $1 and purpose = $2", [userId, purpose]);
    await tx.query(
      "insert into auth.one_time_tokens (token_hash, user_id, purpose, expires_at) values ($1, $2, $3, now() + make_interval(secs => $4))",
      [sha256Hex(token), userId, purpose, TOKEN_TTL[purpose]],
    );
  });
  return token;
}

/** Atomically consume a token. Returns the user id, or null if invalid/expired/used. */
export async function consumeToken(tx: Tx, token: string, purpose: TokenPurpose): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const r = await tx.query<{ user_id: string }>(
    `update auth.one_time_tokens set used_at = now()
      where token_hash = $1 and purpose = $2 and used_at is null and expires_at > now()
      returning user_id`,
    [sha256Hex(token), purpose],
  );
  return r.rows[0]?.user_id ?? null;
}

export async function findUserByEmail(email: string) {
  return asService(async (tx) => {
    const r = await tx.query<{ id: string; email_verified_at: string | null; locale: string | null }>(
      "select u.id, u.email_verified_at, p.locale from auth.users u left join public.profiles p on p.id = u.id where u.email = $1",
      [email],
    );
    return r.rows[0] ?? null;
  });
}

export async function verifyEmailWithToken(token: string): Promise<string | null> {
  return asService(async (tx) => {
    const userId = await consumeToken(tx, token, "email_verification");
    if (!userId) return null;
    await tx.query("update auth.users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [userId]);
    return userId;
  });
}

/** Reset the password and revoke every session: a reset is also a "sign out everywhere". */
export async function resetPasswordWithToken(token: string, newPassword: string): Promise<string | null> {
  const hash = await hashPassword(newPassword);
  return asService(async (tx) => {
    const userId = await consumeToken(tx, token, "password_reset");
    if (!userId) return null;
    // Following the reset link proves control of the inbox, so it also confirms the email.
    await tx.query("update auth.users set password_hash = $1, email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = $2", [
      hash,
      userId,
    ]);
    await tx.query("delete from auth.sessions where user_id = $1", [userId]);
    return userId;
  });
}

/** Change password for a signed-in user after checking the current one (if they have one). */
export async function changePassword(userId: string, currentPassword: string | null, newPassword: string): Promise<"ok" | "wrong_current" | "same"> {
  const existing = await asService((tx) => tx.query<{ password_hash: string | null }>("select password_hash from auth.users where id = $1", [userId]));
  const stored = existing.rows[0]?.password_hash ?? null;
  if (stored) {
    if (!currentPassword || !(await verifyPassword(currentPassword, stored))) return "wrong_current";
    if (await verifyPassword(newPassword, stored)) return "same";
  }
  const hash = await hashPassword(newPassword);
  await asService((tx) => tx.query("update auth.users set password_hash = $1, updated_at = now() where id = $2", [hash, userId]));
  return "ok";
}

export type GoogleProfile = { sub: string; email: string; emailVerified: boolean; name?: string; picture?: string; locale: string };

/**
 * Find or create the account for a Google identity.
 *  - Known identity → that user.
 *  - Unknown identity, Google-verified email matching an account → link (Google proved inbox ownership).
 *  - Otherwise → new account, email marked verified.
 * Returns null if Google didn't verify the email (we never link or create on unverified emails).
 */
export async function upsertGoogleAccount(profile: GoogleProfile): Promise<{ userId: string; banned: boolean } | null> {
  if (!profile.emailVerified) return null;
  return asService(async (tx) => {
    const linked = await tx.query<{ user_id: string }>("select user_id from auth.identities where provider = 'google' and provider_user_id = $1", [profile.sub]);
    let userId = linked.rows[0]?.user_id ?? null;
    if (!userId) {
      const byEmail = await tx.query<{ id: string }>("select id from auth.users where email = $1", [profile.email]);
      userId = byEmail.rows[0]?.id ?? null;
      if (!userId) {
        const created = await tx.query<{ id: string }>(
          "insert into auth.users (email, email_verified_at, raw_user_meta_data) values ($1, now(), $2::jsonb) returning id",
          [profile.email, JSON.stringify({ full_name: profile.name, picture: profile.picture, locale: profile.locale })],
        );
        userId = created.rows[0].id;
      } else {
        await tx.query("update auth.users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [userId]);
      }
      await tx.query("insert into auth.identities (user_id, provider, provider_user_id, email) values ($1, 'google', $2, $3) on conflict do nothing", [
        userId,
        profile.sub,
        profile.email,
      ]);
    }
    const ban = await tx.query<{ banned: boolean }>("select (banned_until is not null and banned_until > now()) as banned from auth.users where id = $1", [userId]);
    return { userId, banned: ban.rows[0]?.banned ?? false };
  });
}

/** Confirm an email address with the six-digit code from the verification email. Returns the user id. */
export async function verifyEmailWithCode(email: string, code: string): Promise<string | null> {
  return asService(async (tx) => {
    const r = await tx.query<{ id: string }>("select id from auth.users where email = $1 and email_verified_at is null", [email]);
    const userId = r.rows[0]?.id;
    if (!userId || !(await consumeEmailCode(tx, userId, "email_verification", code))) return null;
    await tx.query("update auth.users set email_verified_at = now() where id = $1", [userId]);
    // The emailed link for the same address is no longer needed.
    await tx.query("delete from auth.one_time_tokens where user_id = $1 and purpose = 'email_verification'", [userId]);
    return userId;
  });
}

/** Reset the password with the emailed code (same effects as the link: every session ends). */
export async function resetPasswordWithCode(email: string, code: string, newPassword: string): Promise<string | null> {
  const hash = await hashPassword(newPassword);
  return asService(async (tx) => {
    const r = await tx.query<{ id: string }>("select id from auth.users where email = $1", [email]);
    const userId = r.rows[0]?.id;
    if (!userId || !(await consumeEmailCode(tx, userId, "password_reset", code))) return null;
    await tx.query("update auth.users set password_hash = $1, email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = $2", [
      hash,
      userId,
    ]);
    await tx.query("delete from auth.one_time_tokens where user_id = $1 and purpose = 'password_reset'", [userId]);
    await tx.query("delete from auth.sessions where user_id = $1", [userId]);
    return userId;
  });
}

import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { asService, type Tx } from "@/lib/db";
import { getAppSecret } from "@/lib/env/server";
import { safeEqual } from "@/lib/security/crypto";

/*
 * Six-digit codes sent by email (auth.email_codes). The code itself is never stored: only an
 * HMAC keyed with APP_SECRET and bound to the user and purpose, so a database leak can't be
 * used to sign in and a code for one purpose can't be replayed for another.
 */

export type CodePurpose = "email_verification" | "password_reset" | "mfa";

/** Minutes a code stays valid. */
export const CODE_TTL_MINUTES: Record<CodePurpose, number> = { email_verification: 30, password_reset: 15, mfa: 10 };
const MAX_ATTEMPTS = 5;

export const isCodeShape = (code: unknown): code is string => typeof code === "string" && /^\d{6}$/.test(code);

function codeHash(userId: string, purpose: CodePurpose, code: string) {
  return createHmac("sha256", getAppSecret()).update(`email-code:${purpose}:${userId}:${code}`).digest("hex");
}

/** Create a fresh code (replacing any previous one for this purpose) and return it for the email. */
export async function issueEmailCode(userId: string, purpose: CodePurpose, inTx?: Tx): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const run = (fn: (tx: Tx) => Promise<unknown>) => (inTx ? fn(inTx) : asService(fn));
  await run((tx) =>
    tx.query(
      `insert into auth.email_codes (user_id, purpose, code_hash, expires_at)
       values ($1, $2, $3, now() + make_interval(mins => $4))
       on conflict (user_id, purpose) do update
         set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, consumed_at = null, created_at = now()`,
      [userId, purpose, codeHash(userId, purpose, code), CODE_TTL_MINUTES[purpose]],
    ),
  );
  return code;
}

/**
 * Check and consume a code inside the caller's transaction. A wrong guess counts against the
 * code (five strikes and it's dead), so codes can't be brute-forced even across IPs.
 */
export async function consumeEmailCode(tx: Tx, userId: string, purpose: CodePurpose, code: string): Promise<boolean> {
  if (!isCodeShape(code)) return false;
  const r = await tx.query<{ code_hash: string; attempts: number; live: boolean }>(
    `select code_hash, attempts, (consumed_at is null and expires_at > now()) as live
       from auth.email_codes where user_id = $1 and purpose = $2 for update`,
    [userId, purpose],
  );
  const row = r.rows[0];
  if (!row || !row.live || row.attempts >= MAX_ATTEMPTS) return false;
  if (!safeEqual(row.code_hash, codeHash(userId, purpose, code))) {
    await tx.query("update auth.email_codes set attempts = attempts + 1 where user_id = $1 and purpose = $2", [userId, purpose]);
    return false;
  }
  await tx.query("update auth.email_codes set consumed_at = now() where user_id = $1 and purpose = $2", [userId, purpose]);
  return true;
}

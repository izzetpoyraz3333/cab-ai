import "server-only";
import { asService } from "@/lib/db";
import { sha256Hex } from "./crypto";

/*
 * Persistent fixed-window rate limits stored in Postgres (auth.rate_limits), so they hold
 * across restarts and multiple app instances. Keys are hashed: emails and IPs never sit
 * in the table in clear text.
 */

export const LIMITS = {
  loginPerEmail: { limit: 5, windowSeconds: 15 * 60 },
  loginPerIp: { limit: 30, windowSeconds: 15 * 60 },
  registerPerIp: { limit: 5, windowSeconds: 60 * 60 },
  resetPerEmail: { limit: 3, windowSeconds: 60 * 60 },
  resetPerIp: { limit: 10, windowSeconds: 60 * 60 },
  verifyEmailResend: { limit: 3, windowSeconds: 60 * 60 },
  mfaPerUser: { limit: 6, windowSeconds: 15 * 60 },
  contactPerIp: { limit: 5, windowSeconds: 60 * 60 },
} as const;

export type LimitName = keyof typeof LIMITS;

/** Count one attempt. Returns false when the caller is over the limit. */
export async function hitRateLimit(name: LimitName, subject: string): Promise<boolean> {
  const { limit, windowSeconds } = LIMITS[name];
  const key = `${name}:${sha256Hex(subject.toLowerCase())}`;
  return asService(async (tx) => {
    const { rows } = await tx.query<{ ok: boolean }>("select auth.hit_rate_limit($1, $2, $3) as ok", [key, limit, windowSeconds]);
    return rows[0]?.ok === true;
  });
}

/** Clear a counter after success (e.g. a correct password resets the per-email login counter). */
export async function clearRateLimit(name: LimitName, subject: string) {
  const key = `${name}:${sha256Hex(subject.toLowerCase())}`;
  await asService((tx) => tx.query("delete from auth.rate_limits where key = $1", [key]));
}

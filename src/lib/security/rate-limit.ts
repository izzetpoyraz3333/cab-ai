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
  // Six-digit email codes: guesses per address (each code also dies after 5 wrong tries) and sends per user.
  emailCodePerEmail: { limit: 10, windowSeconds: 15 * 60 },
  emailCodeSendPerUser: { limit: 5, windowSeconds: 15 * 60 },
  codePerIp: { limit: 30, windowSeconds: 15 * 60 },
  mfaPerUser: { limit: 6, windowSeconds: 15 * 60 },
  contactPerIp: { limit: 5, windowSeconds: 60 * 60 },
  // Community
  commentPerUser: { limit: 20, windowSeconds: 10 * 60 },
  likePerUser: { limit: 150, windowSeconds: 10 * 60 },
  followPerUser: { limit: 60, windowSeconds: 10 * 60 },
  publishPerUser: { limit: 15, windowSeconds: 60 * 60 },
  reportPerUser: { limit: 10, windowSeconds: 60 * 60 },
  // Account
  exportPerUser: { limit: 5, windowSeconds: 60 * 60 },
  deleteAccountPerUser: { limit: 5, windowSeconds: 60 * 60 },
  uploadPerUser: { limit: 30, windowSeconds: 60 * 60 },
  // Visitors of shared links (no account): client feedback and headline votes.
  feedbackPerIp: { limit: 20, windowSeconds: 60 * 60 },
  pollVotePerIp: { limit: 60, windowSeconds: 60 * 60 },
  brandImportPerUser: { limit: 20, windowSeconds: 60 * 60 },
  // Public live demo on the home page: per visitor IP, and one shared daily budget.
  demoPerIp: { limit: 3, windowSeconds: 24 * 60 * 60 },
  demoGlobal: { limit: 40, windowSeconds: 24 * 60 * 60 },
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

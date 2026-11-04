import "server-only";
import { connection } from "next/server";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { asAnon } from "@/lib/db";
import { isMailConfigured } from "@/lib/email/mailer";
import { isCaptchaEnabled } from "@/lib/security/turnstile";

/*
 * Public system status: live checks (database round trip) plus aggregate, anonymous numbers
 * from public_status(). Exposes only booleans and counts — never configuration values.
 */

export type PublicStatus = {
  database: { up: boolean; latencyMs: number | null };
  ai: boolean;
  email: boolean;
  captcha: boolean;
  uptimeSeconds: number;
  checkedAt: string;
  stats: { jobs24h: number; succeeded24h: number; failed24h: number; p50Ms24h: number; posts7d: number; members: number } | null;
};

export async function getPublicStatus(): Promise<PublicStatus> {
  // Always measured at request time, never prerendered.
  await connection();
  const started = performance.now();
  let up = false;
  let stats: PublicStatus["stats"] = null;
  try {
    const raw = await asAnon(async (tx) => (await tx.query<{ s: Record<string, number | string> }>("select public.public_status() as s")).rows[0]?.s);
    up = true;
    if (raw) {
      const n = (k: string) => Number(raw[k] ?? 0);
      stats = { jobs24h: n("jobs_24h"), succeeded24h: n("succeeded_24h"), failed24h: n("failed_24h"), p50Ms24h: n("p50_ms_24h"), posts7d: n("posts_7d"), members: n("members") };
    }
  } catch {
    up = false;
  }
  return {
    database: { up, latencyMs: up ? Math.round(performance.now() - started) : null },
    ai: isTextAIConfigured(),
    email: isMailConfigured(),
    captcha: isCaptchaEnabled(),
    uptimeSeconds: Math.round(process.uptime()),
    checkedAt: new Date().toISOString(),
    stats,
  };
}

import "server-only";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { fmt } from "@/i18n";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { isMailConfigured } from "@/lib/email/mailer";
import { getServerEnv, isGoogleConfigured } from "@/lib/env/server";
import { publicEnv } from "@/lib/env/public";

export type ConfigCheck = { label: string; ok: boolean };

/** Deployment readiness as booleans only — no secret value ever reaches the page. */
export function getConfigChecks(a: Dictionary["admin"]): ConfigCheck[] {
  const env = getServerEnv();
  const external = Boolean(env.DATABASE_URL);
  return [
    { label: a.checkHttps, ok: publicEnv.siteUrl.startsWith("https://") },
    { label: external ? a.checkDatabase : a.checkDatabaseEmbedded, ok: external || process.env.NODE_ENV !== "production" },
    { label: a.checkAppSecret, ok: Boolean(env.APP_SECRET) },
    { label: a.checkMail, ok: isMailConfigured() },
    { label: a.checkGoogle, ok: isGoogleConfigured() },
    { label: a.checks.gemini, ok: isTextAIConfigured() },
    { label: a.checkCaptcha, ok: Boolean(publicEnv.turnstileSiteKey && env.TURNSTILE_SECRET_KEY) },
    { label: fmt(a.checks.siteUrl, { url: publicEnv.siteUrl }), ok: !publicEnv.siteUrl.includes("localhost") || process.env.NODE_ENV !== "production" },
  ];
}

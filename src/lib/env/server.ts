import "server-only";
import { z } from "zod";
import { aiConfig } from "@/config/ai";

/**
 * Server-only configuration, validated lazily on first use so a missing optional secret
 * surfaces as a clear feature-level "not configured" state rather than a crash.
 * Error messages name variables, never their values.
 */
const bool = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1");

const serverSchema = z.object({
  // --- database
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL").optional(),
  DATABASE_SSL: z.enum(["require", "no-verify", "disable"]).default("require"),
  DB_AUTO_MIGRATE: bool,
  DATA_DIR: z.string().default(".data"),
  // Hosting without a shell: grant admin to this registered account on boot while no admin exists.
  INITIAL_ADMIN_EMAIL: z.email().optional(),
  // Restore the embedded database from DATA_DIR/backups/<name> on boot, only if no database exists yet.
  RESTORE_BACKUP: z.string().regex(/^[\w.-]{1,80}$/, "must be a backup folder name").optional(),
  // Backups kept by POST /api/cron/backup (older ones are deleted).
  BACKUP_KEEP: z.coerce.number().int().min(1).max(60).default(7),
  // Where uploaded images live: "disk" (DATA_DIR/uploads) or "database" (public.media_files).
  // Default: database when DATABASE_URL is set (hosts whose disk is wiped), otherwise disk.
  UPLOAD_STORAGE: z.enum(["disk", "database"]).optional(),
  // --- auth & crypto
  APP_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
  GOOGLE_CLIENT_ID: z.string().min(10).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(10).optional(),
  TURNSTILE_SECRET_KEY: z.string().min(10).optional(),
  // Shared secret for POST /api/cron/* (weekly digest). Unset = the endpoint is disabled.
  CRON_SECRET: z.string().min(24, "must be at least 24 characters").optional(),
  // --- email
  SMTP_URL: z.string().regex(/^smtps?:\/\//, "must be an smtp:// or smtps:// URL").optional(),
  // Optional. Brevo transactional email API key (HTTPS). Used instead of SMTP when set — hosts such as
  // Render's free plan block outbound SMTP ports, so email must go over HTTPS there.
  BREVO_API_KEY: z.string().min(10).optional(),
  MAIL_FROM: z.string().min(3).default("Cab Ai <no-reply@localhost>"),
  // Development/test only: without SMTP, also write each email as JSON into this folder
  // (the E2E suite reads sign-in codes from it). Ignored whenever SMTP_URL is set.
  MAIL_OUTBOX_DIR: z.string().min(1).optional(),
  // --- AI
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_MODEL: z
    .string()
    .regex(/^[a-z0-9][a-z0-9.\-]{2,63}$/i, "Model id may only contain letters, digits, dots and dashes")
    .default(aiConfig.gemini.defaultModel),
  // Comma-separated, tried in order after GEMINI_MODEL. "none" disables fallbacks.
  GEMINI_FALLBACK_MODELS: z
    .string()
    .regex(/^(none|[a-z0-9][a-z0-9.\-]{2,63}(\s*,\s*[a-z0-9][a-z0-9.\-]{2,63})*)$/i, "Comma-separated model ids, or none")
    .optional()
    .transform((v) => (v === undefined ? [...aiConfig.gemini.fallbackModels] : v === "none" ? [] : v.split(",").map((m) => m.trim()))),
  AI_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(180_000).default(aiConfig.defaultTimeoutMs),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const read = (k: string) => process.env[k] || undefined;
  const parsed = serverSchema.safeParse(Object.fromEntries(Object.keys(serverSchema.shape).map((k) => [k, read(k)])));
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")} (${i.message})`).join(", ");
    throw new Error(`Invalid server environment variables: ${names}`);
  }
  cached = parsed.data;
  return cached;
}

const DEV_SECRET = "vyra-development-only-secret-do-not-use-in-production";

/**
 * Root secret for encryption keys and signed cookies. Required in production; a fixed
 * development secret is used locally so the app runs with zero configuration.
 */
export function getAppSecret(): string {
  const secret = getServerEnv().APP_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_SECRET must be set in production (at least 32 random characters).");
  }
  return DEV_SECRET;
}

export function isGoogleConfigured() {
  const env = getServerEnv();
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

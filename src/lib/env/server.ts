import "server-only";
import { z } from "zod";
import { aiConfig } from "@/config/ai";

/**
 * Server-only secrets, validated lazily on first use so a missing optional secret
 * surfaces as a clear feature-level "not configured" state rather than a crash.
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_MODEL: z
    .string()
    .regex(/^[a-z0-9][a-z0-9.\-]{2,63}$/i, "Model id may only contain letters, digits, dots and dashes")
    .default(aiConfig.gemini.defaultModel),
  AI_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(120_000).default(aiConfig.defaultTimeoutMs),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
    AI_TIMEOUT_MS: process.env.AI_TIMEOUT_MS || undefined,
  });
  if (!parsed.success) {
    // Report which variables are wrong without echoing their values.
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid server environment variables: ${names}`);
  }
  cached = parsed.data;
  return cached;
}

import { z } from "zod";

/**
 * Browser-safe configuration. Each variable is referenced literally so Next.js can
 * inline it at build time. Values are optional so the marketing site still renders
 * before Supabase is configured.
 */
const publicSchema = z.object({
  supabaseUrl: z.url().optional(),
  supabasePublishableKey: z.string().min(20).optional(),
  siteUrl: z.url().default("http://localhost:3000"),
});

const parsed = publicSchema.safeParse({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || undefined,
});

if (!parsed.success) {
  // Fail loudly in development; a malformed URL is a configuration bug, not a runtime state.
  throw new Error(`Invalid public environment variables: ${z.prettifyError(parsed.error)}`);
}

export const publicEnv = parsed.data;

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabasePublishableKey);
}

export function getSupabasePublicConfig() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabasePublishableKey) {
    throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
  return { url: publicEnv.supabaseUrl, key: publicEnv.supabasePublishableKey };
}

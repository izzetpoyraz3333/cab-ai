import { z } from "zod";

/**
 * Browser-safe configuration. Each variable is referenced literally so Next.js can
 * inline it at build time. Nothing here may be secret.
 */
const publicSchema = z.object({
  siteUrl: z.url().default("http://localhost:3000"),
  turnstileSiteKey: z.string().min(10).optional(),
});

const parsed = publicSchema.safeParse({
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
});

if (!parsed.success) {
  throw new Error(`Invalid public environment variables: ${z.prettifyError(parsed.error)}`);
}

export const publicEnv = parsed.data;

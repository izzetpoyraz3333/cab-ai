import "server-only";
import { getServerEnv } from "@/lib/env/server";

/**
 * Verify a Cloudflare Turnstile token on our server. When no secret key is configured,
 * CAPTCHA is disabled and this returns true (rate limits still apply).
 */
export async function verifyCaptcha(token: FormDataEntryValue | null, ip: string): Promise<boolean> {
  const secret = getServerEnv().TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8_000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    // Fail closed: if verification can't be reached, the request is refused.
    return false;
  }
}

export function isCaptchaEnabled() {
  return Boolean(getServerEnv().TURNSTILE_SECRET_KEY);
}

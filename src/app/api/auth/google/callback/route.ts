import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { upsertGoogleAccount } from "@/lib/auth/accounts";
import { exchangeCode, OAUTH_COOKIE, unpackState, validateClaims } from "@/lib/auth/google";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { startSession } from "@/lib/auth/sessions";
import { getServerEnv, isGoogleConfigured } from "@/lib/env/server";
import { safeEqual } from "@/lib/security/crypto";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/security/request";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const fail = (reason: string) => {
    const url = new URL("/login", request.nextUrl.origin);
    url.searchParams.set("error", reason);
    return NextResponse.redirect(url);
  };

  const jar = await cookies();
  const saved = unpackState(jar.get(OAUTH_COOKIE)?.value);
  jar.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });

  if (!isGoogleConfigured()) return fail("google_unavailable");
  if (params.get("error")) return fail("oauth_failed");
  if (!(await hitRateLimit("loginPerIp", await clientIp()))) return fail("too_many");

  const state = params.get("state");
  const code = params.get("code");
  // State must match the signed cookie from /start: blocks login-CSRF and replayed callbacks.
  if (!saved || !state || !code || !safeEqual(state, saved.state)) return fail("oauth_failed");

  const claims = await exchangeCode(code, saved.verifier).catch(() => null);
  const profile = validateClaims(claims, { clientId: getServerEnv().GOOGLE_CLIENT_ID!, nonce: saved.nonce });
  if (!profile) return fail("oauth_failed");
  if (!profile.emailVerified) return fail("google_unverified");

  const account = await upsertGoogleAccount(profile);
  if (!account) return fail("google_unverified");
  if (account.banned) return fail("banned");

  // Users with two-step verification enabled land on /mfa (the session starts at aal1).
  await startSession(account.userId);
  return NextResponse.redirect(new URL(safeRedirectPath(saved.next), request.nextUrl.origin));
}

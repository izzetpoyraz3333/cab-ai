import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getActionLocale } from "@/i18n/server";
import { OAUTH_COOKIE, startGoogleFlow } from "@/lib/auth/google";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { isGoogleConfigured } from "@/lib/env/server";
import { publicEnv } from "@/lib/env/public";

export async function GET(request: NextRequest) {
  const loginUrl = new URL("/login", request.nextUrl.origin);
  if (!isGoogleConfigured()) {
    loginUrl.searchParams.set("error", "google_unavailable");
    return NextResponse.redirect(loginUrl);
  }
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
  const { url, cookie, maxAge } = startGoogleFlow(next, await getActionLocale());
  (await cookies()).set(OAUTH_COOKIE, cookie, {
    httpOnly: true,
    secure: publicEnv.siteUrl.startsWith("https://"),
    // Lax: the cookie must come back on Google's top-level redirect to our callback.
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge,
  });
  return NextResponse.redirect(url);
}

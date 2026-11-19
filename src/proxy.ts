import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath } from "@/lib/auth/redirect";
import { isLocale, LOCALE_COOKIE, matchAcceptLanguage, type Locale } from "@/i18n/config";

const ONE_YEAR = 60 * 60 * 24 * 365;
// Kept in sync with src/lib/auth/sessions.ts (the proxy can't import server-only modules).
const SESSION_COOKIES = ["__Host-vyra_session", "vyra_session"];

/**
 * 1. HTTPS: redirect plain HTTP in deployed production.
 * 2. Language: `/tr/...` or `/en/...` sets the language cookie and redirects to the clean URL;
 *    otherwise the cookie (or Accept-Language) picks the language and the request is
 *    rewritten internally to `/{locale}/...`, so URLs stay the same in both languages.
 * 3. Optimistic auth redirect: protected pages without a session cookie go to /login.
 *    This is NOT the authorization boundary — every page, action and route verifies the
 *    session against the database.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Behind a TLS-terminating proxy (Vercel, a load balancer) the original scheme arrives in
  // x-forwarded-proto. Next's own server also sets it to "http" locally, so the redirect is
  // opt-in (FORCE_HTTPS=true, automatic on Vercel) and never applies to localhost.
  const forceHttps = process.env.FORCE_HTTPS === "true" || process.env.VERCEL === "1";
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(request.nextUrl.hostname);
  if (process.env.NODE_ENV === "production" && forceHttps && !isLocal && request.headers.get("x-forwarded-proto") === "http") {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }

  const prefixed = /^\/(en|tr)(?=\/|$)/.exec(pathname);
  if (prefixed) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(prefixed[0].length) || "/";
    const response = NextResponse.redirect(url);
    setLocaleCookie(response, prefixed[1] as Locale);
    return response;
  }

  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(cookieLocale) ? cookieLocale : matchAcceptLanguage(request.headers.get("accept-language"));

  let response: NextResponse;
  if (isProtectedPath(pathname) && !SESSION_COOKIES.some((name) => request.cookies.has(name))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    response = NextResponse.redirect(url);
  } else {
    response = NextResponse.rewrite(new URL(`/${locale}${pathname === "/" ? "" : pathname}${search}`, request.url));
    if (isProtectedPath(pathname)) response.headers.set("Cache-Control", "private, no-store");
  }
  if (cookieLocale !== locale) setLocaleCookie(response, locale);
  return response;
}

function setLocaleCookie(response: NextResponse, locale: Locale) {
  response.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
}

export const config = {
  matcher: [
    // Pages and server actions. API routes (incl. /api/auth/*) and uploaded media are not localized.
    "/((?!api/|media/|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};

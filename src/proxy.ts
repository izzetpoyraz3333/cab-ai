import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { AUTH_PAGES, isProtectedPath } from "@/lib/auth/redirect";
import { isSupabaseConfigured, publicEnv } from "@/lib/env/public";
import type { Database } from "@/lib/supabase/database.types";
import { isLocale, LOCALE_COOKIE, matchAcceptLanguage, type Locale } from "@/i18n/config";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * 1. Language: `/tr/...` or `/en/...` sets the language cookie and redirects to the clean URL;
 *    otherwise the cookie (or Accept-Language) picks the language and the request is
 *    rewritten internally to `/{locale}/...`, so URLs stay the same in both languages.
 * 2. Session: refreshes the Supabase cookie and performs optimistic redirects.
 *    This is NOT the authorization boundary — pages, actions and routes re-verify.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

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
  const rewriteUrl = new URL(`/${locale}${pathname === "/" ? "" : pathname}${search}`, request.url);

  const finish = (response: NextResponse) => {
    if (cookieLocale !== locale) setLocaleCookie(response, locale);
    return response;
  };

  if (!isSupabaseConfigured()) {
    if (isProtectedPath(pathname)) return finish(redirectToLogin(request, pathname + search));
    return finish(NextResponse.rewrite(rewriteUrl));
  }

  let response = NextResponse.rewrite(rewriteUrl, { request });
  const supabase = createServerClient<Database>(publicEnv.supabaseUrl!, publicEnv.supabasePublishableKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.rewrite(rewriteUrl, { request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // getClaims() validates the JWT (and refreshes it if expired). Must run before any response is built.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);

  if (!isSignedIn && isProtectedPath(pathname)) {
    return finish(withCookies(redirectToLogin(request, pathname + search), response));
  }

  if (isSignedIn && (AUTH_PAGES as readonly string[]).includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return finish(withCookies(NextResponse.redirect(url), response));
  }

  if (isProtectedPath(pathname)) response.headers.set("Cache-Control", "private, no-store");
  return finish(response);
}

function setLocaleCookie(response: NextResponse, locale: Locale) {
  response.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
}

function redirectToLogin(request: NextRequest, next: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

/** Carry refreshed auth cookies over to a redirect response. */
function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

export const config = {
  matcher: [
    // Pages and server actions. API routes and the auth callback are not localized.
    "/((?!api/|auth/callback|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};

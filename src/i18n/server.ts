import "server-only";
import { cookies } from "next/headers";
import { locale as rootLocale } from "next/root-params";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "./config";
import { getDictionary } from "./index";

/** Locale for Server Components, from the [locale] root segment (prerender-safe). */
export async function getLocale(): Promise<Locale> {
  const value = await rootLocale();
  return isLocale(value) ? value : defaultLocale;
}

/** Dictionary + locale for Server Components. */
export async function getT() {
  const locale = await getLocale();
  return { t: getDictionary(locale), locale };
}

/**
 * Locale for Server Actions and Route Handlers, where root params are unavailable.
 * The proxy always sets the cookie, so it reflects the language the page was shown in.
 */
export async function getActionLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : defaultLocale;
}

export async function getActionT() {
  const locale = await getActionLocale();
  return { t: getDictionary(locale), locale };
}

export const locales = ["en", "tr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Cookie the proxy reads to choose the language. Not httpOnly: it is a preference, not a secret. */
export const LOCALE_COOKIE = "vyra_locale";

export const localeNames: Record<Locale, string> = { en: "English", tr: "Türkçe" };

/** BCP 47 tags for Intl formatting. */
export const intlLocale: Record<Locale, string> = { en: "en-US", tr: "tr-TR" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** Pick the best supported language from an Accept-Language header. */
export function matchAcceptLanguage(header: string | null): Locale {
  if (!header) return defaultLocale;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}

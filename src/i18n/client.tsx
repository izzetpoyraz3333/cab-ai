"use client";

import { createContext, useContext } from "react";
import type { Locale } from "./config";
import { fmt, getDictionary, translateValidation, type Dictionary } from "./index";

type I18nValue = { locale: Locale; t: Dictionary };

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Only the locale crosses the server/client boundary; each client bundle already
 * contains both dictionaries, so nothing large is serialized into every page.
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <I18nContext value={{ locale, t: getDictionary(locale) }}>{children}</I18nContext>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return {
    ...value,
    fmt,
    /** Translate a Zod message key such as "v.emailInvalid". */
    tv: (message: string | undefined) => translateValidation(message, value.t),
  };
}

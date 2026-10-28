"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE } from "@/i18n/config";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser } from "@/lib/db";

/** Persist the interface language: cookie for every visitor, profile for signed-in users. */
export async function setLocale(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });

  const user = await getSessionUser();
  if (user && !user.mfaPending) {
    // Column grants only allow display_name/avatar_url/locale, so this can't touch anything else.
    await asUser(contextOf(user), (tx) => tx.query("update public.profiles set locale = $1 where id = $2", [locale, user.id]));
  }
  return { ok: true };
}

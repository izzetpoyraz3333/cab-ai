"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/*
 * Cab Ai sets only strictly necessary cookies (session, language, sign-in state), which need no
 * consent under KVKK / ePrivacy — so this is a notice, not a consent wall. The dismissal is a
 * per-browser convenience in localStorage; if storage is unavailable the notice just shows.
 */

const KEY = "cab-cookie-notice";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function CookieNotice() {
  const { t } = useI18n();
  // Server render and first paint: treat as dismissed, so nothing flashes or mismatches.
  const dismissed = useSyncExternalStore(subscribe, read, () => true);
  if (dismissed) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* storage blocked: hide for this page view only */
    }
    listeners.forEach((l) => l());
  }

  return (
    <div role="region" aria-label={t.cookies.label} className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-xl border border-border bg-surface-raised p-4 shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4">
      <div className="flex items-start gap-3">
        <Cookie className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden />
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-muted">
            {t.cookies.body}{" "}
            <Link href="/privacy" className="text-accent-text hover:underline">
              {t.cookies.more}
            </Link>
          </p>
        </div>
        <Button size="sm" onClick={dismiss}>
          {t.cookies.ok}
        </Button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";

const INTERVAL_MS = 30_000;

/**
 * Keeps the notification badge live: polls the unread count while the tab is visible, shows a
 * toast when new notifications arrive and refreshes the server-rendered badge. Polling (not a
 * socket) keeps it cheap and works behind any proxy.
 */
export function LiveNotifications() {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const last = useRef<number | null>(null);

  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!res.ok) return;
        const { count } = (await res.json()) as { count?: number };
        if (stopped || typeof count !== "number") return;
        if (last.current !== null && count > last.current) {
          toast(fmt(t.notifications.newArrived, { n: count - last.current }), {
            action: { label: t.notifications.view, onClick: () => router.push("/dashboard/notifications") },
          });
          router.refresh();
        }
        last.current = count;
      } catch {
        /* offline — try again next tick */
      }
    }
    void check();
    const id = setInterval(check, INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fmt, router, t]);

  return null;
}

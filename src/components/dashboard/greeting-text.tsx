"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";

const noop = () => () => {};

/** "Good morning/afternoon/evening" by the viewer's own clock (the server only knows UTC). */
export function GreetingText() {
  const { t } = useI18n();
  const hour = useSyncExternalStore(noop, () => new Date().getHours(), () => null);
  if (hour === null) return <span aria-hidden>&nbsp;</span>;
  const g = t.dashboard.greeting;
  return <>{hour < 12 ? g.morning : hour < 18 ? g.afternoon : g.evening}</>;
}

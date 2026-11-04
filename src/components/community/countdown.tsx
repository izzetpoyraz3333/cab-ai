"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";

function subscribeTick(onChange: () => void) {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

/**
 * Live "ends in 3d 04:12:09" countdown. Renders the static end date on the server and on the
 * first client render (so hydration matches), then ticks every second.
 */
export function Countdown({ to, fallback, className }: { to: string; fallback: string; className?: string }) {
  const { t, fmt } = useI18n();
  // Whole seconds, so the snapshot is stable between reads within the same second.
  const seconds = useSyncExternalStore(subscribeTick, () => Math.floor(Date.now() / 1000), () => null);
  if (seconds === null) return <span className={className}>{fallback}</span>;
  const ms = Math.max(0, new Date(to).getTime() - seconds * 1000);
  const s = Math.floor(ms / 1000);
  const days = Math.floor(s / 86400);
  const clock = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <span className={className} role="timer" aria-live="off">
      {ms === 0 ? t.challenges.ended : fmt(days > 0 ? t.challenges.countdownDays : t.challenges.countdown, { days, clock })}
    </span>
  );
}

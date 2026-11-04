"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import type { SetupStep } from "@/lib/data/workspace";
import { cn } from "@/lib/utils";

/*
 * Getting-started checklist on the dashboard. Progress comes from the user's real data; hiding
 * it is a per-browser convenience in localStorage (if storage is unavailable it just shows).
 */

const KEY = "vyra-setup-hidden";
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
function hide() {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    /* storage blocked: hidden for this page view only */
  }
  listeners.forEach((l) => l());
}

const STEPS: { id: SetupStep; href: string }[] = [
  { id: "brand", href: "/dashboard/brand/new" },
  { id: "campaign", href: "/dashboard/create" },
  { id: "scene", href: "/dashboard/3d-lab" },
  { id: "share", href: "/dashboard/library" },
  { id: "avatar", href: "/dashboard/settings/profile" },
  { id: "twoFactor", href: "/dashboard/settings/security" },
];

export function SetupChecklist({ progress }: { progress: Record<SetupStep, boolean> }) {
  const { t, fmt } = useI18n();
  const s = t.setup;
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const done = STEPS.filter((x) => progress[x.id]).length;
  if (hidden || done === STEPS.length) return null;
  const pct = Math.round((done / STEPS.length) * 100);

  return (
    <section aria-labelledby="setup-title" className="mb-6 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="setup-title" className="text-[15px] font-semibold">
            {s.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{fmt(s.progress, { done, total: STEPS.length })}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={s.hide} onClick={hide}>
          <X />
        </Button>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={s.title}>
        <div className="h-full rounded-full bg-gradient-to-r from-accent to-secondary transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((step) => {
          const ok = progress[step.id];
          return (
            <li key={step.id}>
              <Link
                href={step.href}
                className={cn(
                  "group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                  ok ? "border-transparent bg-bg-subtle text-subtle" : "border-border hover:border-accent/50 hover:bg-surface-hover",
                )}
              >
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", ok ? "bg-success text-black" : "border border-border-strong")} aria-hidden>
                  {ok && <Check className="size-3" />}
                </span>
                <span className={cn("flex-1", ok && "line-through")}>{s.steps[step.id]}</span>
                <span className="sr-only">{ok ? s.done : s.todo}</span>
                {!ok && <ChevronRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

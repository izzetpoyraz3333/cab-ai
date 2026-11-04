"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Heart, Link2, Palette, Send, Sparkles, Wand2 } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/*
 * Animated product tour for the home page: four steps (brand → brief → campaign → share) that
 * advance on their own every few seconds, with a progress bar on the active tab. The scenes
 * are illustrations built from markup — no video. With reduced motion, nothing auto-advances
 * or animates; the tabs still work.
 */

const STEP_MS = 5200;
const STEPS = ["brand", "brief", "result", "share"] as const;
type Step = (typeof STEPS)[number];
const ICONS = { brand: Palette, brief: Wand2, result: Sparkles, share: Link2 } as const;

const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const readMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ProductTour() {
  const { t } = useI18n();
  const p = t.tour;
  const [active, setActive] = useState<Step>("brand");
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(subscribeMotion, readMotion, () => true);
  const auto = !reduced && !paused;

  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => setActive((s) => STEPS[(STEPS.indexOf(s) + 1) % STEPS.length]), STEP_MS);
    return () => clearTimeout(id);
  }, [active, auto]);

  return (
    <div className="grid gap-6 lg:grid-cols-[0.75fr_1.25fr]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)}>
      <div role="tablist" aria-label={p.label} aria-orientation="vertical" className="flex flex-col gap-2">
        {STEPS.map((step, i) => {
          const Icon = ICONS[step];
          const on = active === step;
          return (
            <button
              key={step}
              type="button"
              role="tab"
              id={`tour-tab-${step}`}
              aria-selected={on}
              aria-controls="tour-panel"
              onClick={() => setActive(step)}
              className={cn(
                "relative overflow-hidden rounded-xl border p-4 text-left transition-colors",
                on ? "border-accent/50 bg-surface" : "border-border bg-transparent hover:bg-surface/60",
              )}
            >
              <span className="flex items-center gap-3">
                <span className={cn("grid size-8 place-items-center rounded-lg", on ? "bg-accent text-white" : "bg-bg-subtle text-subtle")}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="block font-mono text-[11px] text-subtle">0{i + 1}</span>
                  <span className="block text-sm font-semibold">{p.steps[step].title}</span>
                </span>
              </span>
              {on && <span className="mt-2 block pl-11 text-sm text-muted">{p.steps[step].body}</span>}
              {on && auto && <span key={`${step}-bar`} className="tour-progress absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent" style={{ animationDuration: `${STEP_MS}ms` }} aria-hidden />}
            </button>
          );
        })}
      </div>

      <div
        id="tour-panel"
        role="tabpanel"
        aria-labelledby={`tour-tab-${active}`}
        className="relative min-h-[360px] overflow-hidden rounded-2xl border border-border bg-bg-subtle p-6 sm:p-8"
      >
        <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-accent/15 blur-3xl" />
        <div key={active} className={cn("relative", !reduced && "animate-fade-in")}>
          {active === "brand" && <BrandScene />}
          {active === "brief" && <BriefScene animate={!reduced} />}
          {active === "result" && <ResultScene animate={!reduced} />}
          {active === "share" && <ShareScene />}
        </div>
      </div>
    </div>
  );
}

function BrandScene() {
  const { t } = useI18n();
  const s = t.tour.scenes;
  return (
    <div className="space-y-4" aria-hidden>
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="text-xs text-subtle">{s.website}</p>
        <p className="mt-1 font-mono text-sm">nova-coffee.example</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-subtle">{s.palette}</p>
          <div className="mt-2 flex gap-2">
            {["#c2410c", "#14532d", "#fbbf24"].map((c) => (
              <span key={c} className="size-8 rounded-lg ring-1 ring-border-strong" style={{ background: c }} />
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-subtle">{s.voice}</p>
          <p className="mt-2 text-sm">{s.voiceValue}</p>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="text-xs text-subtle">{s.avoid}</p>
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {s.avoidValues.map((v) => (
            <span key={v} className="rounded bg-danger-soft px-2 py-0.5 text-danger line-through">
              {v}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

function BriefScene({ animate }: { animate: boolean }) {
  const { t } = useI18n();
  const s = t.tour.scenes;
  const text = s.briefText;
  const [n, setN] = useState(animate ? 0 : text.length);
  useEffect(() => {
    if (!animate) return;
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 1)), 28);
    return () => clearInterval(id);
  }, [animate, text]);
  return (
    <div className="space-y-4" aria-hidden>
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="text-xs text-subtle">{s.product}</p>
        <p className="mt-1 min-h-12 text-sm">
          {text.slice(0, n)}
          {n < text.length && <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-accent align-middle" />}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        {[s.platform, s.tone].map((v) => (
          <div key={v} className="rounded-xl border border-border bg-surface px-4 py-3">
            {v}
          </div>
        ))}
      </div>
      <span className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">
        <Sparkles className="size-4" /> {s.generate}
      </span>
    </div>
  );
}

function ResultScene({ animate }: { animate: boolean }) {
  const { t } = useI18n();
  const s = t.tour.scenes;
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_0.9fr]" aria-hidden>
      <div className="space-y-2">
        <p className="text-xs font-medium tracking-wide text-subtle uppercase">{s.headlines}</p>
        {s.headlineValues.map((h, i) => (
          <p
            key={h}
            className={cn("rounded-lg border border-border bg-surface p-3 text-sm", animate && "animate-fade-in opacity-0 [animation-fill-mode:forwards]")}
            style={animate ? { animationDelay: `${300 + i * 450}ms` } : undefined}
          >
            {h}
          </p>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl bg-white text-neutral-900 shadow-xl">
        <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold">
          <span className="size-6 rounded-full bg-gradient-to-br from-orange-600 to-green-800" /> novacoffee
        </div>
        <div className="flex aspect-square flex-col justify-end bg-gradient-to-br from-orange-700 to-green-900 p-4 text-white">
          <p className="text-lg leading-tight font-semibold">{s.headlineValues[0]}</p>
        </div>
        <div className="flex gap-3 px-3 py-2 text-neutral-700">
          <Heart className="size-4" />
          <Send className="size-4" />
        </div>
      </div>
    </div>
  );
}

function ShareScene() {
  const { t } = useI18n();
  const s = t.tour.scenes;
  return (
    <div className="space-y-4" aria-hidden>
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="text-xs text-subtle">{s.link}</p>
        <p className="mt-1 truncate font-mono text-sm text-accent-text">vyra.app/share/7f3c9a…</p>
      </div>
      <ul className="space-y-2 text-sm">
        {s.shareValues.map((v) => (
          <li key={v} className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5">
            <Check className="size-4 text-success" /> {v}
          </li>
        ))}
      </ul>
    </div>
  );
}

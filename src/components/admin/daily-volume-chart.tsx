"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";

type Point = { day: string; jobs: number };

/** Fill gaps so every day in the window has a bar (zero-height days still get a hover target). */
function fillDays(points: Point[], days: number): Point[] {
  const byDay = new Map(points.map((p) => [p.day, p.jobs]));
  const out: Point[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    out.push({ day: key, jobs: byDay.get(key) ?? 0 });
  }
  return out;
}


/** Single-series column chart of daily generation volume. Title names the series, so no legend. */
export function DailyVolumeChart({ data, days = 30 }: { data: Point[]; days?: number }) {
  const { t, fmt: f, locale } = useI18n();
  const c = t.admin.chart;
  const dayLabel = new Intl.DateTimeFormat(intlLocale[locale], { month: "short", day: "numeric", timeZone: "UTC" });
  const series = fillDays(data, days);
  const max = Math.max(1, ...series.map((p) => p.jobs));
  const [hover, setHover] = useState<number | null>(null);
  const active = hover !== null ? series[hover] : null;
  const fmt = (day: string) => dayLabel.format(new Date(`${day}T00:00:00Z`));

  return (
    <figure>
      <div className="relative h-40">
        {/* Recessive gridline at the max value */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" aria-hidden />
        <span className="absolute -top-2 right-0 bg-surface pl-1 text-[11px] text-subtle tabular-nums" aria-hidden>
          {max}
        </span>
        <div className="absolute inset-0 flex items-end gap-[2px] border-b border-border-strong" aria-hidden>
          {series.map((p, i) => (
            <div
              key={p.day}
              className="group relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div
                className={`w-full rounded-t-[4px] transition-opacity ${hover !== null && hover !== i ? "opacity-50" : ""}`}
                style={{ height: `${(p.jobs / max) * 100}%`, minHeight: p.jobs > 0 ? 2 : 0, background: "var(--accent)" }}
              />
            </div>
          ))}
        </div>
        {active && hover !== null && (
          <div
            role="status"
            className="pointer-events-none absolute -top-11 z-10 -translate-x-1/2 rounded-md border border-border-strong bg-surface-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg"
            style={{ left: `${((hover + 0.5) / series.length) * 100}%` }}
          >
            <span className="text-muted">{fmt(active.day)}</span> · <span className="font-medium tabular-nums">{f(c.jobs, { n: active.jobs })}</span>
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-subtle" aria-hidden>
        <span>{fmt(series[0].day)}</span>
        <span>{fmt(series[series.length - 1].day)}</span>
      </div>
      <figcaption className="sr-only">{f(c.caption, { days })}</figcaption>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-subtle hover:text-muted">{c.showTable}</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-subtle">
              <th scope="col" className="py-1 font-medium">{c.day}</th>
              <th scope="col" className="py-1 text-right font-medium">{c.jobsCol}</th>
            </tr>
          </thead>
          <tbody>
            {series
              .filter((p) => p.jobs > 0)
              .map((p) => (
                <tr key={p.day} className="border-t border-border">
                  <td className="py-1">{fmt(p.day)}</td>
                  <td className="py-1 text-right tabular-nums">{p.jobs}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

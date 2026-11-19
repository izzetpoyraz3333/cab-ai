/*
 * Small, dependency-free charts for the personal stats page. Single series, one accent hue
 * (no categorical colours), thin bars with rounded data ends on a recessive axis, a hover/focus
 * tooltip per bar, and the same numbers in a table for screen readers.
 */

type Bar = { label: string; value: number; title: string };

/** Vertical bars for a short time series (e.g. six months). */
export function ColumnChart({ bars, caption, valueLabel }: { bars: Bar[]; caption: string; valueLabel: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const peak = bars.reduce((best, b, i) => (b.value > bars[best].value ? i : best), 0);
  return (
    <figure>
      <div className="flex h-48 items-end gap-3 border-b border-border px-1" aria-hidden>
        {bars.map((b, i) => (
          <div key={b.label} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            {/* Hover tooltip; keyboard and screen-reader users get the table below. */}
            <span className="pointer-events-none absolute -top-1 z-10 -translate-y-full rounded-md border border-border bg-surface-raised px-2 py-1 text-[11px] whitespace-nowrap text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
              {b.title}
            </span>
            {i === peak && b.value > 0 && <span className="mb-1 font-mono text-[11px] text-muted">{b.value}</span>}
            <div
              className="w-full max-w-10 rounded-t-[4px] bg-accent transition-[height] duration-500 group-hover:bg-accent-hover"
              style={{ height: `${Math.max(b.value > 0 ? 2 : 0, (b.value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3 px-1" aria-hidden>
        {bars.map((b) => (
          <span key={b.label} className="flex-1 text-center text-[11px] text-subtle">
            {b.label}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.label}>
              <th scope="row">{b.label}</th>
              <td>
                {b.value} {valueLabel}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Labelled horizontal bars for a breakdown by category; the label carries identity, not colour. */
export function BarList({ rows, caption }: { rows: { label: string; value: number }[]; caption: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3" aria-label={caption}>
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span>{r.label}</span>
            <span className="font-mono text-xs text-muted">{r.value}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

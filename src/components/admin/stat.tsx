import { cn, formatNumber } from "@/lib/utils";

/** Single headline number. Text stays in text tokens; no decorative colour. */
export function Stat({ label, value, hint, className }: { label: string; value: number | string; hint?: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface p-5", className)}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{typeof value === "number" ? formatNumber(value) : value}</p>
      {hint && <p className="mt-1 text-xs text-subtle">{hint}</p>}
    </div>
  );
}

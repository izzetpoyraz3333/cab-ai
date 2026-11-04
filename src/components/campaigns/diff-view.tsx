import type { DiffPart } from "@/lib/diff";
import { cn } from "@/lib/utils";

/** One side of a diff: the "before" side shows removals, the "after" side shows additions. */
export function DiffText({ parts, side, className }: { parts: DiffPart[]; side: "before" | "after"; className?: string }) {
  const changed = side === "before" ? "removed" : "added";
  return (
    <p className={cn("text-sm leading-relaxed whitespace-pre-line", className)}>
      {parts.map((p, i) => {
        if (p.type === "same") return <span key={i}>{p.text}</span>;
        if (p.type !== changed) return null;
        return side === "before" ? (
          <del key={i} className="rounded-sm bg-danger-soft text-danger decoration-danger/60">
            {p.text}
          </del>
        ) : (
          <ins key={i} className="rounded-sm bg-success-soft text-success no-underline">
            {p.text}
          </ins>
        );
      })}
    </p>
  );
}

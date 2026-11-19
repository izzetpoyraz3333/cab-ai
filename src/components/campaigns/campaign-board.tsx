"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { GripVertical } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { relativeTime } from "@/i18n/format";
import { setCampaignStage } from "@/lib/actions/board";
import type { BoardCampaign } from "@/lib/data/workspace";
import type { WorkflowStage } from "@/lib/db/types";
import { cn } from "@/lib/utils";

const STAGES: WorkflowStage[] = ["draft", "review", "approved", "published"];
const DOT: Record<WorkflowStage, string> = { draft: "bg-subtle", review: "bg-warning", approved: "bg-success", published: "bg-secondary" };

/**
 * Kanban board of campaigns by workflow stage. Cards are dragged between columns with the mouse,
 * or moved with the "Move to" menu (keyboard and touch friendly). Updates are optimistic and
 * rolled back if the server refuses.
 */
export function CampaignBoard({ campaigns }: { campaigns: BoardCampaign[] }) {
  const { t, fmt, locale } = useI18n();
  const b = t.board;
  const [items, setItems] = useState(campaigns);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<WorkflowStage | null>(null);
  const [, startTransition] = useTransition();

  function move(id: string, stage: WorkflowStage) {
    const before = items;
    const current = items.find((c) => c.id === id);
    if (!current || current.workflow_stage === stage) return;
    setItems((list) => list.map((c) => (c.id === id ? { ...c, workflow_stage: stage } : c)));
    startTransition(async () => {
      const r = await setCampaignStage({ id, stage });
      if (!r.ok) {
        setItems(before);
        toast.error(r.error);
      } else toast.success(fmt(b.moved, { title: current.title, stage: b.stages[stage] }));
    });
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {STAGES.map((stage) => {
        const column = items.filter((c) => c.workflow_stage === stage);
        return (
          <section
            key={stage}
            aria-labelledby={`col-${stage}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(stage);
            }}
            onDragLeave={() => setOver((s) => (s === stage ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain");
              setOver(null);
              setDragging(null);
              if (id) move(id, stage);
            }}
            className={cn("flex min-h-64 flex-col rounded-2xl border bg-bg-subtle p-3 transition-colors", over === stage ? "border-accent bg-accent-soft/40" : "border-border")}
          >
            <h2 id={`col-${stage}`} className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold">
              <span className={cn("size-2 rounded-full", DOT[stage])} aria-hidden />
              {b.stages[stage]}
              <span className="ml-auto rounded-md bg-surface px-1.5 py-0.5 font-mono text-xs text-muted">{column.length}</span>
            </h2>
            <ul className="flex flex-1 flex-col gap-2">
              {column.map((c) => (
                <li
                  key={c.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", c.id);
                    e.dataTransfer.effectAllowed = "move";
                    setDragging(c.id);
                  }}
                  onDragEnd={() => setDragging(null)}
                  className={cn("group rounded-xl border border-border bg-surface p-3 shadow-sm transition-opacity", dragging === c.id && "opacity-40")}
                  data-testid="board-card"
                >
                  <div className="flex items-start gap-2">
                    <GripVertical className="mt-0.5 size-4 shrink-0 cursor-grab text-subtle" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <Link href={`/dashboard/campaigns/${c.id}`} className="line-clamp-2 text-sm font-medium hover:text-accent-text">
                        {c.title}
                      </Link>
                      <p className="mt-1 text-xs text-subtle">
                        {(t.options.platforms as Record<string, string>)[c.platform] ?? c.platform}
                        {c.brand_name ? ` · ${c.brand_name}` : ""} · {fmt(b.versions, { n: c.versions })}
                      </p>
                      <p className="mt-0.5 text-[11px] text-subtle">{relativeTime(c.updated_at, locale)}</p>
                    </div>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-xs text-muted">
                    <span className="sr-only">{fmt(b.moveLabel, { title: c.title })}</span>
                    <span aria-hidden>{b.moveTo}</span>
                    <select
                      value={c.workflow_stage}
                      onChange={(e) => move(c.id, e.target.value as WorkflowStage)}
                      className="flex-1 rounded-md border border-border bg-bg-subtle px-2 py-1 text-xs text-text"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {b.stages[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
              {column.length === 0 && <li className="grid flex-1 place-items-center rounded-xl border border-dashed border-border p-4 text-center text-xs text-subtle">{b.empty}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

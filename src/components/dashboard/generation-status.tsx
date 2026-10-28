"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/surfaces";
import type { GenerationErrorState } from "@/hooks/use-generation";
import { useI18n } from "@/i18n/client";

export function GenerationProgress({ startedAt, onCancel, label }: { startedAt: number; onCancel: () => void; label: string }) {
  const { t } = useI18n();
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  // Stages are a time-based hint, not real server progress — labelled as such for screen readers.
  const stages = t.generation.stages;
  const stage = stages[Math.min(stages.length - 1, Math.floor(seconds / 4))];

  return (
    <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-surface p-6" role="status" aria-live="polite">
      <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-accent/10">
        <div className="h-full w-1/3 animate-[shimmer_1.4s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-accent to-transparent [background-size:400px_100%]" />
      </div>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="size-5 animate-spin rounded-full border-2 border-accent/25 border-t-accent" aria-hidden />
          <div>
            <p className="text-sm font-medium">
              {label}… <span className="text-subtle tabular-nums">{seconds}s</span>
            </p>
            <p className="text-xs text-muted">
              <span className="sr-only">{t.generation.estimatedStep}</span>
              {stage}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <Ban /> {t.generation.cancel}
        </Button>
      </div>
      <div className="mt-6 space-y-3" aria-hidden>
        <div className="skeleton h-4 w-2/3 rounded" />
        <div className="skeleton h-4 w-full rounded" />
        <div className="skeleton h-4 w-5/6 rounded" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="skeleton h-24 rounded-lg" />
          <div className="skeleton h-24 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

const NOT_RETRYABLE = ["quota_exceeded", "account_suspended", "ai_not_configured", "accounting_unavailable", "invalid_input", "feature_unavailable"];

export function GenerationErrorPanel({ error, onRetry }: { error: GenerationErrorState; onRetry: () => void }) {
  const { t } = useI18n();
  const messages = t.errors as Record<string, string>;
  // The server sends an English fallback; the code picks the translated text.
  const message = messages[error.code] ?? messages[error.message] ?? error.message;
  const title =
    error.code === "ai_not_configured" ? t.generation.notConnected : error.code === "quota_exceeded" ? t.generation.outOfCredits : t.generation.failed;
  return (
    <Alert tone={error.code === "quota_exceeded" ? "warning" : "danger"}>
      <AlertTriangle />
      <div className="flex-1">
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-muted">{message}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {!NOT_RETRYABLE.includes(error.code) && (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <RotateCcw /> {t.common.retry}
            </Button>
          )}
          {error.code === "quota_exceeded" && (
            <Button asChild size="sm" variant="secondary">
              <Link href="/dashboard/usage">{t.generation.viewUsage}</Link>
            </Button>
          )}
        </div>
      </div>
    </Alert>
  );
}

export function CancelledNotice() {
  const { t } = useI18n();
  const [before, after] = t.generation.cancelled.split("{history}");
  return (
    <Alert tone="info">
      <Ban />
      <p>
        {before}
        <Link href="/dashboard/history" className="text-accent-text hover:underline">
          {t.generation.historyLink}
        </Link>
        {after}
      </p>
    </Alert>
  );
}

/** "5 credits · 45 left this month · charged only on success" */
export function CostLine({ cost, remaining, showPolicy = true }: { cost: number | null; remaining: number | null; showPolicy?: boolean }) {
  const { t, fmt } = useI18n();
  const parts = [cost !== null ? fmt(t.generation.costLine, { cost }) : t.generation.costUnavailable];
  if (remaining !== null) parts.push(fmt(t.generation.leftThisMonth, { n: remaining }));
  if (showPolicy) parts.push(t.generation.chargedOnSuccess);
  return <>{parts.join(" · ")}</>;
}

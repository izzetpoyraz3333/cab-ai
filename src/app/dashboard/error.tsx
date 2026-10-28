"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-xl border border-border bg-surface p-8 text-center">
      <AlertTriangle className="mx-auto size-6 text-warning" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">We couldn&apos;t load this page</h1>
      <p className="mt-2 text-sm text-muted">
        The database may be temporarily unavailable or your session may have expired. Try again in a moment.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="secondary" onClick={() => retry()}>
          Try again
        </Button>
        <Button asChild variant="ghost">
          <a href="/login">Sign in again</a>
        </Button>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-xl border border-border bg-surface p-8 text-center">
      <AlertTriangle className="mx-auto size-6 text-warning" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">{t.status.pageErrorTitle}</h1>
      <p className="mt-2 text-sm text-muted">{t.status.pageErrorBody}</p>
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="secondary" onClick={() => retry()}>
          {t.common.tryAgain}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/login">{t.status.signInAgain}</Link>
        </Button>
      </div>
    </div>
  );
}

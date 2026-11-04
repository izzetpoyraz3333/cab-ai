"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { resolveReport, restoreContent } from "@/lib/actions/admin";

export function ReportActions({ reportId, targetType }: { reportId: string; targetType: "prompt" | "post" | "comment" | "user" }) {
  const { t } = useI18n();
  const a = t.admin;
  const [pending, startTransition] = useTransition();
  const decide = (decision: "hide" | "dismiss") =>
    startTransition(async () => {
      const result = await resolveReport({ reportId, decision });
      if (!result.ok) return void toast.error(result.error);
      toast.success(decision === "hide" ? a.hiddenToast : a.dismissedToast);
    });
  return (
    <div className="flex shrink-0 gap-2">
      <Button size="sm" variant="danger" disabled={pending} onClick={() => decide("hide")}>
        {targetType === "user" ? a.suspendAuthor : a.hide}
      </Button>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => decide("dismiss")}>
        {a.dismiss}
      </Button>
    </div>
  );
}

export function RestoreButton({ targetType, targetId }: { targetType: "prompt" | "post" | "comment"; targetId: string }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await restoreContent({ targetType, targetId });
          if (!result.ok) return void toast.error(result.error);
          toast.success(t.admin.restoredToast);
        })
      }
    >
      {t.admin.restore}
    </Button>
  );
}

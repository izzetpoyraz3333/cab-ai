"use client";

import { StatusPage } from "@/components/layout/status-page";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

export default function SegmentError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  return (
    <StatusPage
      code={digest ? `Error · ${digest}` : "Error"}
      title={t.status.errorTitle}
      description={t.status.errorBody}
      primary={{ label: t.status.backHome, href: "/" }}
    >
      <Button variant="secondary" onClick={() => retry()}>
        {t.common.tryAgain}
      </Button>
    </StatusPage>
  );
}

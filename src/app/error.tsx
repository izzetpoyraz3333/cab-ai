"use client";

import { StatusPage } from "@/components/layout/status-page";
import { Button } from "@/components/ui/button";

export default function SegmentError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  return (
    <StatusPage
      code={digest ? `Error · ${digest}` : "Error"}
      title="Something went wrong."
      description="An unexpected error occurred. Try again, and if it keeps happening, let us know the reference code above."
    >
      <Button variant="secondary" onClick={() => retry()}>
        Try again
      </Button>
    </StatusPage>
  );
}

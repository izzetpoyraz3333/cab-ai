"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const notConfigured = error instanceof Error && error.message.includes("SUPABASE_SERVICE_ROLE_KEY");
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-xl border border-border bg-surface p-8 text-center">
      <AlertTriangle className="mx-auto size-6 text-warning" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">{notConfigured ? "Admin data isn't available" : "We couldn't load this page"}</h1>
      <p className="mt-2 text-sm text-muted">
        {notConfigured
          ? "The admin panel needs SUPABASE_SERVICE_ROLE_KEY on the server. Add it to the environment and restart."
          : "Something went wrong while loading admin data. Try again."}
      </p>
      <Button variant="secondary" className="mt-6" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}

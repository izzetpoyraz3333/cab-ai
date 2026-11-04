"use client";

import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/surfaces";
import type { ActionState } from "@/lib/actions/types";

export function SubmitButton({
  children,
  className,
  variant,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} className={className} variant={variant}>
      {children}
    </Button>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (state.status === "idle" || !state.message) return null;
  const success = state.status === "success";
  return (
    <Alert tone={success ? "success" : "danger"}>
      {success ? <CheckCircle2 /> : <AlertCircle />}
      <p>{state.message}</p>
    </Alert>
  );
}

"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { describedBy, Field, Input } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { deleteAccount, setDigestOptIn } from "@/lib/actions/account";
import { idleState } from "@/lib/actions/types";

/** Downloads the export through fetch so errors (rate limit, expired session) show a message. */
export function ExportDataButton() {
  const { t } = useI18n();
  const a = t.account;
  const [pending, setPending] = useState(false);
  async function download() {
    setPending(true);
    try {
      const res = await fetch("/api/account/export", { credentials: "same-origin" });
      if (!res.ok) {
        toast.error(res.status === 429 ? a.exportTooOften : a.exportFailed);
        return;
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "vyra-ai-data.json";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(a.exportReady);
    } catch {
      toast.error(a.exportFailed);
    } finally {
      setPending(false);
    }
  }
  return (
    <Button variant="secondary" onClick={download} loading={pending}>
      <Download /> {a.exportButton}
    </Button>
  );
}

export function DeleteAccountDialog({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const { t, fmt } = useI18n();
  const a = t.account;
  const [state, action] = useActionState(deleteAccount, idleState);
  const errors = state.fieldErrors ?? {};
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger">
          <Trash2 /> {a.deleteButton}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{a.deleteTitle}</DialogTitle>
          <DialogDescription>{a.deleteBody}</DialogDescription>
        </DialogHeader>
        <Alert tone="danger">
          <AlertTriangle />
          <p>{a.deleteWarning}</p>
        </Alert>
        <form action={action} className="flex flex-col gap-4" noValidate>
          <FormMessage state={state} />
          <Field label={fmt(a.deleteConfirmLabel, { email })} htmlFor="confirmEmail" error={errors.confirmEmail}>
            <Input {...describedBy("confirmEmail", errors.confirmEmail)} name="confirmEmail" type="email" autoComplete="off" spellCheck={false} />
          </Field>
          {hasPassword && (
            <Field label={a.deletePassword} htmlFor="delete-password" error={errors.password}>
              <Input {...describedBy("delete-password", errors.password)} id="delete-password" name="password" type="password" autoComplete="current-password" />
            </Field>
          )}
          <SubmitButton variant="danger">{a.deleteFinal}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Weekly digest opt-in switch. */
export function DigestToggle({ initial }: { initial: boolean }) {
  const { t } = useI18n();
  const a = t.account;
  const [on, setOn] = useState(initial);
  const [pending, setPending] = useState(false);
  async function toggle() {
    setPending(true);
    try {
      const r = await setDigestOptIn(!on);
      if (!r.ok) return void toast.error(r.error);
      setOn(r.data.on);
      toast.success(r.data.on ? a.digestOn : a.digestOff);
    } finally {
      setPending(false);
    }
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={a.digestTitle}
      disabled={pending}
      onClick={toggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 ${on ? "bg-accent" : "bg-border-strong"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

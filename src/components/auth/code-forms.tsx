"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { MailCheck, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { resendVerificationCode, resetPasswordWithEmailCode, verifyEmailCode } from "@/lib/actions/auth";
import { idleState } from "@/lib/actions/types";
import { NewPasswordFields } from "./auth-forms";

/** Six-digit code input: digits only, one-time-code autofill on phones. */
export function CodeInput({ id = "code", name = "code", value, onChange, error, autoFocus = true }: { id?: string; name?: string; value?: string; onChange?: (v: string) => void; error?: string; autoFocus?: boolean }) {
  const [own, setOwn] = useState("");
  const current = value ?? own;
  return (
    <Input
      {...describedBy(id, error)}
      name={name}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      maxLength={6}
      autoFocus={autoFocus}
      value={current}
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, "").slice(0, 6);
        if (onChange) onChange(v);
        else setOwn(v);
      }}
      className="text-center font-mono text-lg tracking-[0.4em]"
    />
  );
}

/** "Didn't get it?" with a cooldown so the button can't be hammered. */
function useCooldown(seconds: number) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, () => setLeft(seconds)] as const;
}

function SentTo({ email }: { email: string }) {
  const { t, fmt } = useI18n();
  return (
    <p className="flex items-start gap-2 rounded-lg bg-bg-subtle p-3 text-sm text-muted">
      <MailCheck className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
      <span>{fmt(t.codes.sentTo, { email })}</span>
    </p>
  );
}

/** Enter the code from the confirmation email; success signs the account in. */
export function VerifyEmailForm({ email, next }: { email: string; next?: string }) {
  const { t } = useI18n();
  const c = t.codes;
  const [state, action] = useActionState(verifyEmailCode, idleState);
  const [pending, startTransition] = useTransition();
  const [left, startCooldown] = useCooldown(45);
  const errors = state.fieldErrors ?? {};
  return (
    <div className="flex flex-col gap-4">
      <SentTo email={email} />
      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormMessage state={state} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next ?? "/dashboard"} />
        <Field label={c.label} htmlFor="code" error={errors.code}>
          <CodeInput error={errors.code} />
        </Field>
        <SubmitButton>{c.confirm}</SubmitButton>
      </form>
      <Button
        variant="ghost"
        size="sm"
        className="self-center"
        loading={pending}
        disabled={left > 0}
        onClick={() =>
          startTransition(async () => {
            const r = await resendVerificationCode(email);
            if (!r.ok) return void toast.error(r.error);
            toast.success(c.resent);
            startCooldown();
          })
        }
      >
        <RotateCw /> {left > 0 ? `${c.resend} (${left})` : c.resend}
      </Button>
      <p className="text-center text-xs text-subtle">
        {c.wrongEmail}{" "}
        <Link href="/register" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
          {c.startOver}
        </Link>
      </p>
    </div>
  );
}

/** Reset the password with the emailed code and a new password. */
export function ResetWithCodeForm({ email }: { email: string }) {
  const { t } = useI18n();
  const c = t.codes;
  const [state, action] = useActionState(resetPasswordWithEmailCode, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage state={state} />
        <Link href="/login" className="text-sm text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
          {t.auth.backToSignIn}
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <SentTo email={email} />
      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormMessage state={state} />
        <input type="hidden" name="email" value={email} />
        <Field label={c.label} htmlFor="code" error={errors.code}>
          <CodeInput error={errors.code} />
        </Field>
        <NewPasswordFields errors={errors} />
        <SubmitButton>{t.auth.updatePassword}</SubmitButton>
      </form>
      <p className="text-center text-xs text-subtle">
        {c.noCode}{" "}
        <Link href="/forgot-password" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
          {c.sendAgain}
        </Link>
      </p>
    </div>
  );
}

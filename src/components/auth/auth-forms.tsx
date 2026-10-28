"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { describedBy, Field, Input } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { useI18n } from "@/i18n/client";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/lib/actions/auth";
import { idleState } from "@/lib/actions/types";

function PasswordInput({ id, name, autoComplete, error, hint }: { id: string; name: string; autoComplete: string; error?: string; hint?: string }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...describedBy(id, error, hint)}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        maxLength={72}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-subtle hover:text-text"
        aria-label={visible ? t.auth.hidePassword : t.auth.showPassword}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const { t } = useI18n();
  const [state, action] = useActionState(signIn, idleState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next ?? "/dashboard"} />
      <FormMessage state={state} />
      <Field label={t.auth.email} htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <Field label={t.auth.password} htmlFor="password" error={errors.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" error={errors.password} />
      </Field>
      <div className="-mt-1 text-right">
        <Link href="/forgot-password" className="text-[13px] text-accent-text hover:underline">
          {t.auth.forgotLink}
        </Link>
      </div>
      <SubmitButton>{t.auth.signIn}</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(signUp, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label={t.auth.name} htmlFor="displayName" error={errors.displayName}>
        <Input
          {...describedBy("displayName", errors.displayName)}
          name="displayName"
          autoComplete="name"
          required
          maxLength={80}
          defaultValue={state.values?.displayName}
        />
      </Field>
      <Field label={t.auth.email} htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <Field label={t.auth.password} htmlFor="password" error={errors.password} hint={t.auth.passwordHint}>
        <PasswordInput id="password" name="password" autoComplete="new-password" error={errors.password} hint={t.auth.passwordHint} />
      </Field>
      <SubmitButton>{t.auth.createAccount}</SubmitButton>
      <p className="text-center text-xs text-subtle">
        {t.auth.agree}{" "}
        <Link href="/terms" className="underline hover:text-text">
          {t.auth.terms}
        </Link>{" "}
        {t.auth.and}{" "}
        <Link href="/privacy" className="underline hover:text-text">
          {t.auth.privacy}
        </Link>
        .
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(requestPasswordReset, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label={t.auth.email} htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <SubmitButton>{t.auth.sendReset}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const { t } = useI18n();
  const [state, action] = useActionState(updatePassword, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage state={state} />
        <Link href="/dashboard" className="text-sm text-accent-text hover:underline">
          {t.auth.continueToDashboard}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label={t.auth.newPassword} htmlFor="password" error={errors.password} hint={t.auth.passwordHint}>
        <PasswordInput id="password" name="password" autoComplete="new-password" error={errors.password} />
      </Field>
      <Field label={t.auth.confirmPassword} htmlFor="confirmPassword" error={errors.confirmPassword}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" error={errors.confirmPassword} />
      </Field>
      <SubmitButton>{t.auth.updatePassword}</SubmitButton>
    </form>
  );
}

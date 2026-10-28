"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { describedBy, Field, Input } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/lib/actions/auth";
import { idleState } from "@/lib/actions/types";

function PasswordInput({
  id,
  name,
  autoComplete,
  error,
  hint,
}: {
  id: string;
  name: string;
  autoComplete: string;
  error?: string;
  hint?: string;
}) {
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
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, idleState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next ?? "/dashboard"} />
      <FormMessage state={state} />
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" error={errors.password} />
      </Field>
      <div className="-mt-1 text-right">
        <Link href="/forgot-password" className="text-[13px] text-accent-text hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton>Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(signUp, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Name" htmlFor="displayName" error={errors.displayName}>
        <Input {...describedBy("displayName", errors.displayName)} name="displayName" autoComplete="name" required maxLength={80} defaultValue={state.values?.displayName} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        error={errors.password}
        hint="At least 8 characters, with a letter and a number."
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
        />
      </Field>
      <SubmitButton>Create account</SubmitButton>
      <p className="text-center text-xs text-subtle">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="underline hover:text-text">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-text">
          Privacy policy
        </Link>
        .
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, idleState);
  const errors = state.fieldErrors ?? {};
  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage state={state} />
        <Link href="/dashboard" className="text-sm text-accent-text hover:underline">
          Continue to your dashboard →
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="New password" htmlFor="password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
        <PasswordInput id="password" name="password" autoComplete="new-password" error={errors.password} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" error={errors.confirmPassword} />
      </Field>
      <SubmitButton>Update password</SubmitButton>
    </form>
  );
}

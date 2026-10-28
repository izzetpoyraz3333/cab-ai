"use client";

import { useActionState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { signOutEverywhere, updateProfile } from "@/lib/actions/workspace";
import { idleState } from "@/lib/actions/types";

export function ProfileForm({ displayName, email, locale }: { displayName: string; email: string; locale: string }) {
  const [state, action] = useActionState(updateProfile, idleState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Display name" htmlFor="displayName" error={errors.displayName}>
        <Input
          {...describedBy("displayName", errors.displayName)}
          name="displayName"
          maxLength={80}
          defaultValue={state.values?.displayName ?? displayName}
          autoComplete="name"
        />
      </Field>
      <Field label="Email" htmlFor="email" hint="Contact support to change the email on your account.">
        <Input {...describedBy("email", undefined, "Contact support")} value={email} readOnly disabled />
      </Field>
      <Field label="Interface language" htmlFor="locale" hint="Turkish interface is planned; your preference is saved now.">
        <Select id="locale" name="locale" defaultValue={state.values?.locale ?? locale}>
          <option value="en">English</option>
          <option value="tr">Türkçe (coming soon)</option>
        </Select>
      </Field>
      <SubmitButton className="self-start">Save profile</SubmitButton>
    </form>
  );
}

export function SignOutEverywhereButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await signOutEverywhere();
          // On success the action redirects; we only get here on failure.
          if (result && !result.ok) toast.error(result.error);
        })
      }
    >
      <LogOut /> Sign out of all devices
    </Button>
  );
}

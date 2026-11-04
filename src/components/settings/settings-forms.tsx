"use client";

import { useActionState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { useI18n } from "@/i18n/client";
import { localeNames, locales } from "@/i18n/config";
import { signOutEverywhere } from "@/lib/actions/auth";
import { updateProfile } from "@/lib/actions/workspace";
import { idleState, type ActionState } from "@/lib/actions/types";

export function ProfileForm({
  displayName,
  username,
  bio,
  email,
  locale,
}: {
  displayName: string;
  username: string;
  bio: string;
  email: string;
  locale: string;
}) {
  const { t } = useI18n();
  const s = t.settings;
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await updateProfile(prev, fd);
    // A language change must re-render every page in the new language.
    if (result.status === "success" && fd.get("locale") !== locale) window.location.reload();
    return result;
  }, idleState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label={s.displayName} htmlFor="displayName" error={errors.displayName}>
        <Input
          {...describedBy("displayName", errors.displayName)}
          name="displayName"
          maxLength={80}
          defaultValue={state.values?.displayName ?? displayName}
          autoComplete="name"
        />
      </Field>
      <Field label={s.username} htmlFor="username" error={errors.username} hint={s.usernameHint}>
        <Input
          {...describedBy("username", errors.username, s.usernameHint)}
          name="username"
          maxLength={24}
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.values?.username ?? username}
          autoComplete="username"
        />
      </Field>
      <Field label={s.bio} htmlFor="bio" optional error={errors.bio} hint={s.bioHint}>
        <Textarea {...describedBy("bio", errors.bio, s.bioHint)} name="bio" rows={3} maxLength={280} defaultValue={state.values?.bio ?? bio} />
      </Field>
      <Field label={s.email} htmlFor="email" hint={s.emailHint}>
        <Input {...describedBy("email", undefined, s.emailHint)} value={email} readOnly disabled />
      </Field>
      <Field label={s.interfaceLanguage} htmlFor="locale" hint={s.interfaceLanguageHint}>
        <Select id="locale" name="locale" defaultValue={state.values?.locale ?? locale}>
          {locales.map((l) => (
            <option key={l} value={l}>
              {localeNames[l]}
            </option>
          ))}
        </Select>
      </Field>
      <SubmitButton className="self-start">{s.saveProfile}</SubmitButton>
    </form>
  );
}

export function SignOutEverywhereButton() {
  const { t } = useI18n();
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
      <LogOut /> {t.settings.signOutAll}
    </Button>
  );
}

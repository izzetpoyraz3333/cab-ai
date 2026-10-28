"use client";

import { useActionState } from "react";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Turnstile } from "@/components/auth/turnstile";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { useI18n } from "@/i18n/client";
import { submitContact } from "@/lib/actions/contact";
import { idleState } from "@/lib/actions/types";

const TOPICS = ["general", "pro", "team", "support", "feedback"] as const;

export function ContactForm({ defaultTopic = "general" }: { defaultTopic?: string }) {
  const { t } = useI18n();
  const c = t.marketing.contact;
  const [state, action] = useActionState(submitContact, idleState);
  const errors = state.fieldErrors ?? {};
  const v = state.values ?? {};
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      {/* Honeypot, hidden from people and assistive tech. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          {c.honeypot}
          <input name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={c.name} htmlFor="name" error={errors.name}>
          <Input {...describedBy("name", errors.name)} name="name" autoComplete="name" maxLength={100} required defaultValue={v.name} />
        </Field>
        <Field label={c.email} htmlFor="email" error={errors.email}>
          <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={v.email} />
        </Field>
      </div>
      <Field label={c.topic} htmlFor="topic">
        <Select id="topic" name="topic" defaultValue={v.topic ?? defaultTopic}>
          {TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {c.topics[topic]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={c.message} htmlFor="message" error={errors.message}>
        <Textarea {...describedBy("message", errors.message)} name="message" rows={6} maxLength={4000} required defaultValue={v.message} />
      </Field>
      <Turnstile resetKey={state} />
      <SubmitButton className="justify-self-start">{c.send}</SubmitButton>
    </form>
  );
}

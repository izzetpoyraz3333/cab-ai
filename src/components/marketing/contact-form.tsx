"use client";

import { useActionState } from "react";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms/form-parts";
import { submitContact } from "@/lib/actions/contact";
import { idleState } from "@/lib/actions/types";

const topics = [
  { value: "general", label: "General question" },
  { value: "pro", label: "Pro plan waitlist" },
  { value: "team", label: "Team plan waitlist" },
  { value: "support", label: "Account support" },
  { value: "feedback", label: "Product feedback" },
];

export function ContactForm({ defaultTopic = "general" }: { defaultTopic?: string }) {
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
          Company website
          <input name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" error={errors.name}>
          <Input {...describedBy("name", errors.name)} name="name" autoComplete="name" maxLength={100} required defaultValue={v.name} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input {...describedBy("email", errors.email)} name="email" type="email" autoComplete="email" required defaultValue={v.email} />
        </Field>
      </div>
      <Field label="Topic" htmlFor="topic">
        <Select id="topic" name="topic" defaultValue={v.topic ?? defaultTopic}>
          {topics.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Message" htmlFor="message" error={errors.message}>
        <Textarea {...describedBy("message", errors.message)} name="message" rows={6} maxLength={4000} required defaultValue={v.message} />
      </Field>
      <SubmitButton className="justify-self-start">Send message</SubmitButton>
    </form>
  );
}

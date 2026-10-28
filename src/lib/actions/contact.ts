"use server";

import { getActionT } from "@/i18n/server";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import { contactSchema } from "@/lib/validation/entities";
import { failure, invalid, textFields, type ActionState } from "./types";

export async function submitContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["name", "email", "topic", "message"]);
  // Honeypot: real users never see or fill this field.
  if (formData.get("company_website")) return { status: "success", message: t.actions.contactThanks };

  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  if (!isSupabaseConfigured()) return failure(t.actions.contactNotConnected, values);

  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").insert(parsed.data);
  if (error) {
    console.error("[contact] insert failed", error.code);
    return failure(t.actions.contactFailed, values);
  }
  return { status: "success", message: t.actions.contactThanks };
}

"use server";

import { isSupabaseConfigured } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import { contactSchema } from "@/lib/validation/entities";
import { failure, invalid, textFields, type ActionState } from "./types";

export async function submitContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textFields(formData, ["name", "email", "topic", "message"]);
  // Honeypot: real users never see or fill this field.
  if (formData.get("company_website")) return { status: "success", message: "Thanks — we'll be in touch." };

  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  if (!isSupabaseConfigured()) return failure("The contact form isn't connected yet. Please email us instead.", values);

  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").insert(parsed.data);
  if (error) {
    console.error("[contact] insert failed", error.code);
    return failure("We couldn't send your message. Please try again or email us.", values);
  }
  return { status: "success", message: "Thanks — your message has been received. We usually reply within two working days." };
}

"use server";

import { after } from "next/server";
import { siteConfig } from "@/config/site";
import { getActionT } from "@/i18n/server";
import { asAnon } from "@/lib/db";
import { emailTemplates, sendMail } from "@/lib/email/mailer";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/security/request";
import { verifyCaptcha } from "@/lib/security/turnstile";
import { contactSchema } from "@/lib/validation/entities";
import { failure, invalid, textFields, type ActionState } from "./types";

export async function submitContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["name", "email", "topic", "message"]);
  // Honeypot: real users never see or fill this field.
  if (formData.get("company_website")) return { status: "success", message: t.actions.contactThanks };

  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const ip = await clientIp();
  if (!(await verifyCaptcha(formData.get("captchaToken"), ip))) return failure(t.auth.captchaRequired, values);
  if (!(await hitRateLimit("contactPerIp", ip))) return failure(t.actions.tooManyRequests, values);

  try {
    // Inserted as `anon`: RLS allows inserting a message but never reading one back.
    await asAnon((tx) =>
      tx.query("insert into public.contact_messages (name, email, topic, message) values ($1, $2, $3, $4)", [
        parsed.data.name,
        parsed.data.email,
        parsed.data.topic,
        parsed.data.message,
      ]),
    );
  } catch (error) {
    console.error("[contact] insert failed", error instanceof Error ? error.message : error);
    return failure(t.actions.contactFailed, values);
  }
  // The message is saved; also email it to the team inbox (after the response, so a slow or
  // failing mail server never delays or breaks the form). Replying answers the sender.
  after(async () => {
    try {
      await sendMail({ to: siteConfig.contactEmail, ...emailTemplates.contact(parsed.data) });
    } catch (error) {
      console.error("[contact] email failed", error instanceof Error ? error.message : error);
    }
  });
  return { status: "success", message: t.actions.contactThanks };
}

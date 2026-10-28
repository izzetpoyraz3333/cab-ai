"use server";

import { redirect } from "next/navigation";
import { getActionT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { isSupabaseConfigured, publicEnv } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import { failure, invalid, textFields, type ActionState } from "./types";

function callbackUrl(next: string) {
  const url = new URL("/auth/callback", publicEnv.siteUrl);
  url.searchParams.set("next", next);
  return url.toString();
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["email"]);
  const parsed = loginSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  if (!isSupabaseConfigured()) return failure(t.actions.authNotConfigured, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return failure(t.actions.confirmEmail, values);
    if (error.status === 429) return failure(t.actions.tooManyAttempts, values);
    // Generic on purpose: don't reveal whether the email exists.
    return failure(t.actions.badCredentials, values);
  }
  redirect(safeRedirectPath(formData.get("next")));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t, locale } = await getActionT();
  const values = textFields(formData, ["displayName", "email"]);
  const parsed = registerSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  if (!isSupabaseConfigured()) return failure(t.actions.authNotConfigured, values);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // The profile trigger copies display_name and locale into public.profiles.
      data: { display_name: parsed.data.displayName, locale },
      emailRedirectTo: callbackUrl("/dashboard"),
    },
  });
  if (error) {
    if (error.code === "weak_password") return failure(t.actions.weakPassword, values);
    if (error.status === 429) return failure(t.actions.tooManySignups, values);
    // Only returned when email confirmation is disabled; keep the message neutral.
    if (error.code === "user_already_exists") return failure(t.actions.cannotCreate, values);
    return failure(t.actions.signupFailed, values);
  }

  if (data.session) redirect("/dashboard");
  return { status: "success", message: t.actions.checkInbox };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  if (!isSupabaseConfigured()) return failure(t.actions.authNotConfigured, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl("/reset-password"),
  });
  if (error?.status === 429) return failure(t.actions.tooManyRequests, values);
  // Same response whether or not the account exists.
  return { status: "success", message: t.actions.resetSent };
}

export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return invalid(parsed.error, undefined, t.actions.fixFields);
  if (!isSupabaseConfigured()) return failure(t.actions.authNotConfigured);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return failure(t.actions.resetExpired);

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return failure(t.actions.samePassword);
    if (error.code === "weak_password") return failure(t.actions.weakPassword);
    return failure(t.actions.updatePasswordFailed);
  }
  return { status: "success", message: t.actions.passwordUpdated };
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

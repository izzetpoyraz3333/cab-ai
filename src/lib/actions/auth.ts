"use server";

import { redirect } from "next/navigation";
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

const NOT_CONFIGURED = "Sign-in is not available yet: the authentication service has not been configured.";

function callbackUrl(next: string) {
  const url = new URL("/auth/callback", publicEnv.siteUrl);
  url.searchParams.set("next", next);
  return url.toString();
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textFields(formData, ["email"]);
  const parsed = loginSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values);
  if (!isSupabaseConfigured()) return failure(NOT_CONFIGURED, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return failure("Please confirm your email address first — check your inbox for the link.", values);
    }
    if (error.status === 429) return failure("Too many attempts. Please wait a minute and try again.", values);
    // Generic on purpose: don't reveal whether the email exists.
    return failure("Incorrect email or password.", values);
  }
  redirect(safeRedirectPath(formData.get("next")));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textFields(formData, ["displayName", "email"]);
  const parsed = registerSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values);
  if (!isSupabaseConfigured()) return failure(NOT_CONFIGURED, values);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: callbackUrl("/dashboard"),
    },
  });
  if (error) {
    if (error.code === "weak_password") return failure("That password is too easy to guess. Try a longer one.", values);
    if (error.status === 429) return failure("Too many sign-up attempts. Please wait a minute and try again.", values);
    if (error.code === "user_already_exists") {
      // Only returned when email confirmation is disabled; keep the message neutral.
      return failure("We couldn't create an account with those details. Try signing in instead.", values);
    }
    return failure("We couldn't create your account right now. Please try again.", values);
  }

  if (data.session) redirect("/dashboard");
  return {
    status: "success",
    message: "Check your inbox — we sent a confirmation link to finish creating your account.",
  };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textFields(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  if (!isSupabaseConfigured()) return failure(NOT_CONFIGURED, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl("/reset-password"),
  });
  if (error?.status === 429) return failure("Too many requests. Please wait a minute and try again.");
  // Same response whether or not the account exists.
  return {
    status: "success",
    message: "If an account exists for that email, a reset link is on its way. It expires in one hour.",
  };
}

export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return failure(NOT_CONFIGURED);
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return failure("Your reset link has expired. Request a new one.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return failure("Choose a password you haven't used for this account.");
    if (error.code === "weak_password") return failure("That password is too easy to guess. Try a longer one.");
    return failure("We couldn't update your password. Please try again.");
  }
  return { status: "success", message: "Your password has been updated." };
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

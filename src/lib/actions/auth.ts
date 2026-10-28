"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import {
  changePassword,
  createPasswordAccount,
  findUserByEmail,
  issueToken,
  resetPasswordWithToken,
  verifyCredentials,
} from "@/lib/auth/accounts";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { endAllSessions, endSession, startSession } from "@/lib/auth/sessions";
import { emailTemplates, sendMail } from "@/lib/email/mailer";
import { publicEnv } from "@/lib/env/public";
import { clearRateLimit, hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/security/request";
import { verifyCaptcha } from "@/lib/security/turnstile";
import { forgotPasswordSchema, loginSchema, passwordSchema, registerSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { failure, invalid, textFields, type ActionState, type MutationResult } from "./types";

function link(path: string, token: string) {
  const url = new URL(path, publicEnv.siteUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

async function sendVerification(userId: string, email: string, locale: "en" | "tr") {
  const token = await issueToken(userId, "email_verification");
  await sendMail({ to: email, ...emailTemplates.verify(locale, link("/api/auth/verify", token)) });
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["email"]);
  const parsed = loginSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const { email, password } = parsed.data;
  const ip = await clientIp();

  if (!(await verifyCaptcha(formData.get("captchaToken"), ip))) return failure(t.auth.captchaRequired, values);
  // Both limits count every attempt, so a correct guess after a burst is still refused.
  const [emailOk, ipOk] = await Promise.all([hitRateLimit("loginPerEmail", email), hitRateLimit("loginPerIp", ip)]);
  if (!emailOk || !ipOk) return failure(t.actions.tooManyAttempts, values);

  const result = await verifyCredentials(email, password);
  if (!result.ok) {
    if (result.reason === "unverified") return failure(t.actions.confirmEmail, values);
    // "banned" deliberately looks like a wrong password to avoid confirming the account.
    return failure(t.actions.badCredentials, values);
  }
  await clearRateLimit("loginPerEmail", email);
  await startSession(result.userId);
  redirect(safeRedirectPath(formData.get("next")));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t, locale } = await getActionT();
  const values = textFields(formData, ["displayName", "email"]);
  const parsed = registerSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const ip = await clientIp();
  if (!(await verifyCaptcha(formData.get("captchaToken"), ip))) return failure(t.auth.captchaRequired, values);
  if (!(await hitRateLimit("registerPerIp", ip))) return failure(t.actions.tooManySignups, values);

  const userId = await createPasswordAccount({ ...parsed.data, locale });
  if (userId) {
    await sendVerification(userId, parsed.data.email, locale);
  } else {
    // Already registered: respond identically (no account enumeration). If that account is
    // still unverified, re-send its link so a genuine owner isn't stuck.
    const existing = await findUserByEmail(parsed.data.email);
    if (existing && !existing.email_verified_at && (await hitRateLimit("verifyEmailResend", parsed.data.email))) {
      await sendVerification(existing.id, parsed.data.email, existing.locale === "tr" ? "tr" : "en");
    }
  }
  return { status: "success", message: t.actions.checkInbox };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t, locale } = await getActionT();
  const values = textFields(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const ip = await clientIp();
  if (!(await verifyCaptcha(formData.get("captchaToken"), ip))) return failure(t.auth.captchaRequired, values);
  if (!(await hitRateLimit("resetPerIp", ip))) return failure(t.actions.tooManyRequests, values);

  // Same response whether or not the account exists; per-email limit silently caps emails sent.
  const user = await findUserByEmail(parsed.data.email);
  if (user && (await hitRateLimit("resetPerEmail", parsed.data.email))) {
    const token = await issueToken(user.id, "password_reset");
    await sendMail({ to: parsed.data.email, ...emailTemplates.reset(user.locale === "tr" ? "tr" : locale, link("/reset-password", token)) });
  }
  return { status: "success", message: t.actions.resetSent };
}

/** Complete a reset from the emailed link. All existing sessions are revoked. */
export async function resetPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const parsed = resetPasswordSchema.safeParse({ password: formData.get("password"), confirmPassword: formData.get("confirmPassword") });
  if (!parsed.success) return invalid(parsed.error, undefined, t.actions.fixFields);
  const token = formData.get("token");
  const userId = typeof token === "string" ? await resetPasswordWithToken(token, parsed.data.password) : null;
  if (!userId) return failure(t.actions.resetExpired);
  return { status: "success", message: t.actions.passwordUpdated };
}

const changeSchema = z
  .object({ currentPassword: z.string().max(72).optional(), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "v.passwordsMatch" });

/** Signed-in password change. Other sessions are signed out; this one stays. */
export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user || user.mfaPending) return failure(t.errors.unauthorized);
  const parsed = changeSchema.safeParse({
    currentPassword: formData.get("currentPassword") || undefined,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return invalid(parsed.error, undefined, t.actions.fixFields);
  if (!(await hitRateLimit("loginPerEmail", user.email))) return failure(t.actions.tooManyAttempts);

  const result = await changePassword(user.id, parsed.data.currentPassword ?? null, parsed.data.password);
  if (result === "wrong_current") return { status: "error", message: t.actions.fixFields, fieldErrors: { currentPassword: t.actions.badCredentials } };
  if (result === "same") return failure(t.actions.samePassword);
  await endAllSessions(user.id, user.sessionId);
  return { status: "success", message: t.actions.passwordUpdated };
}

export async function signOut() {
  await endSession();
  redirect("/login");
}

export async function signOutEverywhere(): Promise<MutationResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.actions.notSignedIn };
  await endAllSessions(user.id);
  await endSession();
  redirect("/login");
}

"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import {
  changePassword,
  createPasswordAccount,
  findUserByEmail,
  issueToken,
  resetPasswordWithCode,
  resetPasswordWithToken,
  verifyCredentials,
  verifyEmailWithCode,
} from "@/lib/auth/accounts";
import { CODE_TTL_MINUTES, issueEmailCode } from "@/lib/auth/email-codes";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { endAllSessions, endSession, startSession } from "@/lib/auth/sessions";
import { emailTemplates, sendMail } from "@/lib/email/mailer";
import { publicEnv } from "@/lib/env/public";
import { clearRateLimit, hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/security/request";
import { verifyCaptcha } from "@/lib/security/turnstile";
import { emailSchema, forgotPasswordSchema, loginSchema, passwordSchema, registerSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { failure, invalid, textFields, type ActionState, type MutationResult } from "./types";

function link(path: string, token: string) {
  const url = new URL(path, publicEnv.siteUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

/** The confirmation email carries both a link and a six-digit code; either one works. */
async function sendVerification(userId: string, email: string, locale: "en" | "tr") {
  const [token, code] = await Promise.all([issueToken(userId, "email_verification"), issueEmailCode(userId, "email_verification")]);
  await sendMail({ to: email, ...emailTemplates.verify(locale, link("/api/auth/verify", token), { value: code, minutes: CODE_TTL_MINUTES.email_verification }) });
}

/** Where to enter an emailed code. The address travels in the URL only to pre-fill the form. */
function codePage(path: "/verify-email" | "/reset-password", email: string, next?: string) {
  const params = new URLSearchParams({ email });
  if (next) params.set("next", next);
  return `${path}?${params.toString()}`;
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
    if (result.reason === "unverified") {
      // The password was right: send a fresh code (rate-limited) and take them to enter it.
      const user = await findUserByEmail(email);
      if (user && (await hitRateLimit("verifyEmailResend", email))) await sendVerification(user.id, email, user.locale === "tr" ? "tr" : "en");
      redirect(codePage("/verify-email", email, safeRedirectPath(formData.get("next"))));
    }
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
  // Same destination either way: the code form never reveals whether the address was new.
  redirect(codePage("/verify-email", parsed.data.email));
}

const codeFormSchema = z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6}$/, "v.code") });

/** Confirm the email with the six-digit code, then sign the new account straight in. */
export async function verifyEmailCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["email", "code"]);
  const parsed = codeFormSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const ip = await clientIp();
  const [emailOk, ipOk] = await Promise.all([hitRateLimit("emailCodePerEmail", parsed.data.email), hitRateLimit("codePerIp", ip)]);
  if (!emailOk || !ipOk) return failure(t.actions.tooManyAttempts, values);
  const userId = await verifyEmailWithCode(parsed.data.email, parsed.data.code);
  if (!userId) return failure(t.codes.invalid, values);
  await startSession(userId);
  redirect(safeRedirectPath(formData.get("next")));
}

/** Send a new confirmation code. Always answers the same, whether or not the address needs one. */
export async function resendVerificationCode(email: string): Promise<MutationResult> {
  const { t } = await getActionT();
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: t.codes.invalidEmail };
  if (!(await hitRateLimit("codePerIp", await clientIp()))) return { ok: false, error: t.actions.tooManyRequests };
  const user = await findUserByEmail(parsed.data);
  if (user && !user.email_verified_at && (await hitRateLimit("verifyEmailResend", parsed.data))) {
    await sendVerification(user.id, parsed.data, user.locale === "tr" ? "tr" : "en");
  }
  return { ok: true, data: undefined };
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
    const [token, code] = await Promise.all([issueToken(user.id, "password_reset"), issueEmailCode(user.id, "password_reset")]);
    await sendMail({
      to: parsed.data.email,
      ...emailTemplates.reset(user.locale === "tr" ? "tr" : locale, link("/reset-password", token), { value: code, minutes: CODE_TTL_MINUTES.password_reset }),
    });
  }
  // Everyone goes to the code form: it doesn't reveal whether the account exists.
  redirect(codePage("/reset-password", parsed.data.email));
}

/** Reset with the emailed six-digit code instead of the link. Every session is ended. */
export async function resetPasswordWithEmailCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["email", "code"]);
  const parsed = codeFormSchema.safeParse(values);
  const passwords = resetPasswordSchema.safeParse({ password: formData.get("password"), confirmPassword: formData.get("confirmPassword") });
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  if (!passwords.success) return invalid(passwords.error, values, t.actions.fixFields);
  const ip = await clientIp();
  const [emailOk, ipOk] = await Promise.all([hitRateLimit("emailCodePerEmail", parsed.data.email), hitRateLimit("codePerIp", ip)]);
  if (!emailOk || !ipOk) return failure(t.actions.tooManyAttempts, values);
  const userId = await resetPasswordWithCode(parsed.data.email, parsed.data.code, passwords.data.password);
  if (!userId) return failure(t.codes.invalid, values);
  return { status: "success", message: t.actions.passwordUpdated };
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

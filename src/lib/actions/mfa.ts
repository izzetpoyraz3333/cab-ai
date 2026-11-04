"use server";

import { createHmac } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { CODE_TTL_MINUTES, consumeEmailCode, issueEmailCode } from "@/lib/auth/email-codes";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { emailTemplates, sendMail } from "@/lib/email/mailer";
import { getSessionUser } from "@/lib/auth/session";
import { elevateSession } from "@/lib/auth/sessions";
import { asService } from "@/lib/db";
import { getAppSecret } from "@/lib/env/server";
import { decrypt, encrypt, safeEqual } from "@/lib/security/crypto";
import { clearRateLimit, hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp, userAgent } from "@/lib/security/request";
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, otpauthUri, verifyTotpCode } from "@/lib/security/totp";
import type { MutationResult } from "./types";

/*
 * TOTP two-step verification. Secrets are AES-256-GCM encrypted at rest; codes can't be
 * replayed (last accepted time step is stored); attempts are rate-limited per user; the
 * session token rotates on success. Recovery codes are shown once and stored as hashes.
 */

const PURPOSE = "totp-secret";
const code6 = z.string().regex(/^\d{6}$/);
const uuid = z.uuid();

export type EnrollmentData = { factorId: string; qrCode: string; secret: string };

export async function startTotpEnrollment(): Promise<MutationResult<EnrollmentData>> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  if (user.mfaEnrolled) return { ok: false, error: t.mfa.enrollFailed };

  const secret = generateTotpSecret();
  const factorId = await asService(async (tx) => {
    // Drop abandoned enrollments.
    await tx.query("delete from auth.mfa_factors where user_id = $1 and status = 'unverified'", [user.id]);
    const r = await tx.query<{ id: string }>("insert into auth.mfa_factors (user_id, secret_ciphertext) values ($1, $2) returning id", [
      user.id,
      encrypt(secret, getAppSecret(), PURPOSE),
    ]);
    return r.rows[0].id;
  });
  const { default: QRCode } = await import("qrcode");
  const qrCode = await QRCode.toDataURL(otpauthUri(secret, user.email), { errorCorrectionLevel: "M", margin: 1, width: 220 });
  return { ok: true, data: { factorId, qrCode, secret } };
}

async function audit(userId: string, action: string) {
  const [ip, ua] = await Promise.all([clientIp(), userAgent()]);
  await asService((tx) =>
    tx.query(
      "insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details) values ($1::uuid, $2, 'user', $1::text, $3::jsonb)",
      [userId, action, JSON.stringify({ ip, user_agent: ua })],
    ),
  );
}

type VerifyResult = MutationResult<{ recoveryCodes?: string[]; ticket?: string }>;

/*
 * Finishing a new enrollment is two steps so the recovery codes are actually seen: the
 * code check returns them with a short-lived ticket bound to this session and factor, and
 * the session is upgraded only when the user confirms they saved them (completeEnrollment).
 * Upgrading at once would rotate the session cookie, re-render /mfa and redirect away
 * before the codes appear.
 */
const TICKET_TTL_MS = 10 * 60_000;
function signTicket(sessionId: string, factorId: string, exp: number) {
  return createHmac("sha256", getAppSecret()).update(`mfa-enroll:${sessionId}:${factorId}:${exp}`).digest("base64url");
}

/**
 * Verify a 6-digit code. For a new factor this completes enrollment and returns recovery
 * codes (the client shows them, then continues). For an existing factor it upgrades the
 * session to aal2 and redirects to `next`.
 */
export async function verifyTotp(input: { factorId: string; code: string; next?: string }): Promise<VerifyResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  if (!uuid.safeParse(input.factorId).success || !code6.safeParse(input.code).success) return { ok: false, error: t.mfa.invalidCode };
  if (!(await hitRateLimit("mfaPerUser", user.id))) return { ok: false, error: t.mfa.tooMany };

  const outcome = await asService(async (tx) => {
    const r = await tx.query<{ id: string; status: string; secret_ciphertext: string; last_used_step: number | null }>(
      "select id, status, secret_ciphertext, last_used_step from auth.mfa_factors where id = $1 and user_id = $2 and factor_type = 'totp' for update",
      [input.factorId, user.id],
    );
    const factor = r.rows[0];
    if (!factor) return null;
    const step = verifyTotpCode(decrypt(factor.secret_ciphertext, getAppSecret(), PURPOSE), input.code, factor.last_used_step);
    if (step === null) return null;
    await tx.query(
      "update auth.mfa_factors set last_used_step = $1, status = 'verified', verified_at = coalesce(verified_at, now()) where id = $2",
      [step, factor.id],
    );
    let recoveryCodes: string[] | undefined;
    if (factor.status === "unverified") {
      const generated = generateRecoveryCodes();
      await tx.query("delete from auth.recovery_codes where user_id = $1", [user.id]);
      for (const hash of generated.hashes) await tx.query("insert into auth.recovery_codes (user_id, code_hash) values ($1, $2)", [user.id, hash]);
      recoveryCodes = generated.codes;
    }
    return { recoveryCodes };
  });
  if (!outcome) return { ok: false, error: t.mfa.invalidCode };

  if (outcome.recoveryCodes) {
    const exp = Date.now() + TICKET_TTL_MS;
    const ticket = `${input.factorId}.${exp}.${signTicket(user.sessionId, input.factorId, exp)}`;
    return { ok: true, data: { recoveryCodes: outcome.recoveryCodes, ticket } };
  }
  await clearRateLimit("mfaPerUser", user.id);
  await elevateSession(user.sessionId);
  if (user.isAdmin) await audit(user.id, "admin.mfa_verified");
  redirect(safeRedirectPath(input.next, user.isAdmin ? "/admin" : "/dashboard"));
}

/** Second step of a new enrollment: the user saved their recovery codes; upgrade the session. */
export async function completeEnrollment(input: { ticket: string; next?: string }): Promise<MutationResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  const [factorId, expRaw, mac] = String(input.ticket).split(".");
  const exp = Number(expRaw);
  if (!uuid.safeParse(factorId).success || !Number.isFinite(exp) || exp < Date.now() || !mac || !safeEqual(mac, signTicket(user.sessionId, factorId, exp))) {
    return { ok: false, error: t.mfa.invalidCode };
  }
  const verified = await asService(async (tx) => {
    const r = await tx.query("select 1 from auth.mfa_factors where id = $1 and user_id = $2 and status = 'verified'", [factorId, user.id]);
    return r.rowCount > 0;
  });
  if (!verified) return { ok: false, error: t.mfa.invalidCode };
  await clearRateLimit("mfaPerUser", user.id);
  await elevateSession(user.sessionId);
  await audit(user.id, user.isAdmin ? "admin.mfa_enrolled" : "user.mfa_enrolled");
  redirect(safeRedirectPath(input.next, user.isAdmin ? "/admin" : "/dashboard"));
}

/** Sign in with a one-time recovery code when the authenticator is unavailable. */
export async function verifyRecoveryCode(input: { code: string; next?: string }): Promise<MutationResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  if (!/^[A-Za-z0-9-]{8,12}$/.test(input.code)) return { ok: false, error: t.mfa.invalidCode };
  if (!(await hitRateLimit("mfaPerUser", user.id))) return { ok: false, error: t.mfa.tooMany };

  const used = await asService(async (tx) => {
    const r = await tx.query("update auth.recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null returning id", [
      user.id,
      hashRecoveryCode(input.code),
    ]);
    return r.rowCount > 0;
  });
  if (!used) return { ok: false, error: t.mfa.invalidCode };
  await clearRateLimit("mfaPerUser", user.id);
  await elevateSession(user.sessionId);
  await audit(user.id, "user.mfa_recovery_code_used");
  redirect(safeRedirectPath(input.next, user.isAdmin ? "/admin" : "/dashboard"));
}

// ---------------------------------------------------------------- email codes as the second factor

/** The verified second factor's type, or null when the user has none. */
async function verifiedFactor(userId: string) {
  return asService(async (tx) => {
    const r = await tx.query<{ id: string; factor_type: "totp" | "email" }>(
      "select id, factor_type from auth.mfa_factors where user_id = $1 and status = 'verified' limit 1",
      [userId],
    );
    return r.rows[0] ?? null;
  });
}

/**
 * Email a six-digit sign-in code. Allowed while enrolling (no factor yet) or when email is the
 * user's factor — never for an authenticator-app account, so email can't bypass the app.
 */
export async function sendEmailMfaCode(): Promise<MutationResult> {
  const { t, locale } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  const factor = await verifiedFactor(user.id);
  if (factor && factor.factor_type !== "email") return { ok: false, error: t.codes.notEmailFactor };
  if (!(await hitRateLimit("emailCodeSendPerUser", user.id))) return { ok: false, error: t.codes.tooManySends };
  const code = await issueEmailCode(user.id, "mfa");
  await sendMail({ to: user.email, ...emailTemplates.mfaCode(locale, code, CODE_TTL_MINUTES.mfa) });
  return { ok: true, data: undefined };
}

/**
 * Verify an emailed sign-in code. Without a factor this turns on email 2FA (and returns the
 * recovery codes plus a ticket, exactly like a new authenticator); with an email factor it
 * upgrades the session and redirects.
 */
export async function verifyEmailMfa(input: { code: string; next?: string }): Promise<VerifyResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  if (!code6.safeParse(input.code).success) return { ok: false, error: t.mfa.invalidCode };
  if (!(await hitRateLimit("mfaPerUser", user.id))) return { ok: false, error: t.mfa.tooMany };

  const outcome = await asService(async (tx) => {
    const f = await tx.query<{ id: string; factor_type: string }>(
      "select id, factor_type from auth.mfa_factors where user_id = $1 and status = 'verified' for update",
      [user.id],
    );
    const factor = f.rows[0];
    if (factor && factor.factor_type !== "email") return null;
    if (!(await consumeEmailCode(tx, user.id, "mfa", input.code))) return null;
    if (factor) return { factorId: factor.id, recoveryCodes: undefined };
    // Enrolment: the code proved control of the inbox.
    await tx.query("delete from auth.mfa_factors where user_id = $1 and status = 'unverified'", [user.id]);
    const created = await tx.query<{ id: string }>(
      "insert into auth.mfa_factors (user_id, factor_type, status, verified_at) values ($1, 'email', 'verified', now()) returning id",
      [user.id],
    );
    const generated = generateRecoveryCodes();
    await tx.query("delete from auth.recovery_codes where user_id = $1", [user.id]);
    for (const hash of generated.hashes) await tx.query("insert into auth.recovery_codes (user_id, code_hash) values ($1, $2)", [user.id, hash]);
    return { factorId: created.rows[0].id, recoveryCodes: generated.codes };
  });
  if (!outcome) return { ok: false, error: t.mfa.invalidCode };

  if (outcome.recoveryCodes) {
    const exp = Date.now() + TICKET_TTL_MS;
    const ticket = `${outcome.factorId}.${exp}.${signTicket(user.sessionId, outcome.factorId, exp)}`;
    return { ok: true, data: { recoveryCodes: outcome.recoveryCodes, ticket } };
  }
  await clearRateLimit("mfaPerUser", user.id);
  await elevateSession(user.sessionId);
  if (user.isAdmin) await audit(user.id, "admin.mfa_verified");
  redirect(safeRedirectPath(input.next, user.isAdmin ? "/admin" : "/dashboard"));
}

/** Turn off 2FA. Requires an aal2 session; administrators can't. */
export async function disableTotp(): Promise<MutationResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.errors.unauthorized };
  if (user.isAdmin) return { ok: false, error: t.settings.adminCannotDisable };
  if (user.aal !== "aal2") return { ok: false, error: t.errors.mfa_required };
  await asService(async (tx) => {
    await tx.query("delete from auth.mfa_factors where user_id = $1", [user.id]);
    await tx.query("delete from auth.recovery_codes where user_id = $1", [user.id]);
  });
  await audit(user.id, "user.mfa_disabled");
  return { ok: true, data: undefined };
}

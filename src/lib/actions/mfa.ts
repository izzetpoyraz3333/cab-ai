"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { elevateSession } from "@/lib/auth/sessions";
import { asService } from "@/lib/db";
import { getAppSecret } from "@/lib/env/server";
import { decrypt, encrypt } from "@/lib/security/crypto";
import { hitRateLimit } from "@/lib/security/rate-limit";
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
      "insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details) values ($1, $2, 'user', $1, $3::jsonb)",
      [userId, action, JSON.stringify({ ip, user_agent: ua })],
    ),
  );
}

type VerifyResult = MutationResult<{ recoveryCodes?: string[] }>;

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
      "select id, status, secret_ciphertext, last_used_step from auth.mfa_factors where id = $1 and user_id = $2 for update",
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

  await elevateSession(user.sessionId);
  if (user.isAdmin) await audit(user.id, "admin.mfa_verified");
  if (outcome.recoveryCodes) return { ok: true, data: { recoveryCodes: outcome.recoveryCodes } };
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
  await elevateSession(user.sessionId);
  await audit(user.id, "user.mfa_recovery_code_used");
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

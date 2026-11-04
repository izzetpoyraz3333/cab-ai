"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { getSessionUser, withUser } from "@/lib/auth/session";
import { clearSessionCookie } from "@/lib/auth/sessions";
import { asService, one, pgErrorMessage } from "@/lib/db";
import { dummyPasswordHash, verifyPassword } from "@/lib/security/crypto";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { deleteUpload } from "@/lib/storage/uploads";
import { failure, type ActionState, type MutationResult } from "./types";

/*
 * Permanent account deletion. The user confirms by typing their email and, for accounts with
 * a password, the current password. Deleting auth.users cascades to every table the user owns;
 * counters on other people's content are adjusted by the same triggers that maintain them.
 */

const schema = z.object({ confirmEmail: z.string().trim().toLowerCase().max(254), password: z.string().max(200).optional() });

export async function deleteAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const a = t.account;
  const user = await getSessionUser();
  if (!user || user.mfaPending) return failure(t.errors.unauthorized);
  const parsed = schema.safeParse({ confirmEmail: formData.get("confirmEmail") ?? "", password: formData.get("password") || undefined });
  if (!parsed.success || parsed.data.confirmEmail !== user.email) return { status: "error", message: a.deleteMismatch, fieldErrors: { confirmEmail: a.deleteMismatch } };
  if (!(await hitRateLimit("deleteAccountPerUser", user.id))) return failure(t.actions.tooManyAttempts);

  const stored = await asService((tx) => one<{ password_hash: string | null }>(tx, "select password_hash from auth.users where id = $1", [user.id]));
  if (stored?.password_hash) {
    const ok = await verifyPassword(parsed.data.password ?? "", stored.password_hash);
    if (!ok) return { status: "error", message: t.actions.fixFields, fieldErrors: { password: t.actions.badCredentials } };
  } else {
    // Keep timing similar for Google-only accounts.
    await verifyPassword("x", await dummyPasswordHash());
  }

  let files: { avatar: string | null; logos: string[] };
  try {
    files = await asService(async (tx) => {
      const avatar = await one<{ avatar_file: string | null }>(tx, "select avatar_file from public.profiles where id = $1", [user.id]);
      const logos = await tx.query<{ logo_file: string }>("select logo_file from public.brands where user_id = $1 and logo_file is not null", [user.id]);
      await tx.query("delete from auth.users where id = $1", [user.id]);
      return { avatar: avatar?.avatar_file ?? null, logos: logos.rows.map((r) => r.logo_file) };
    });
  } catch (error) {
    if (/last/i.test(pgErrorMessage(error))) return failure(a.deleteLastAdmin);
    console.error("[account] delete failed", pgErrorMessage(error));
    return failure(t.actions.saveFailed);
  }
  // Uploaded files go too (after the rows are gone, so a failure can't leave a half-deleted account).
  await Promise.all([deleteUpload("avatars", files.avatar), ...files.logos.map((f) => deleteUpload("logos", f))]);
  await clearSessionCookie();
  redirect("/login?deleted=1");
}

/** Turn the weekly digest email on or off (written as the user, under RLS). */
export async function setDigestOptIn(on: boolean): Promise<MutationResult<{ on: boolean }>> {
  const { t } = await getActionT();
  if (typeof on !== "boolean") return { ok: false, error: t.actions.invalidItem };
  try {
    await withUser((tx, user) => tx.query("update public.profiles set digest_opt_in = $1 where id = $2", [on, user.id]));
    return { ok: true, data: { on } };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: t.actions.saveFailed };
  }
}

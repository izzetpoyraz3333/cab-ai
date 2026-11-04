import "server-only";
import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/security/request";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { MAX_UPLOAD_BYTES, processImage, UploadError } from "./uploads";

/** Shared plumbing for upload routes: origin, session, 2FA, rate limit, size, image processing. */

export type UploadErrorCode = "unauthorized" | "forbidden" | "rate_limited" | "too_large" | "not_image" | "too_big_dimensions" | "not_found" | "internal";

export const uploadError = (code: UploadErrorCode, status: number) =>
  NextResponse.json({ ok: false, error: code }, { status, headers: { "Cache-Control": "private, no-store" } });
export const uploadOk = (body: Record<string, unknown>) => NextResponse.json({ ok: true, ...body }, { headers: { "Cache-Control": "private, no-store" } });

export async function authorizeUpload(request: Request): Promise<SessionUser | NextResponse> {
  if (!isSameOrigin(request)) return uploadError("forbidden", 403);
  const user = await getSessionUser();
  if (!user || user.mfaPending) return uploadError("unauthorized", 401);
  return user;
}

/** Read the `file` field, rate-limit, then validate and re-encode it. */
export async function readImage(request: Request, user: SessionUser, kind: "avatars" | "logos"): Promise<Buffer | NextResponse> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) return uploadError("too_large", 413);
  if (!(await hitRateLimit("uploadPerUser", user.id))) return uploadError("rate_limited", 429);
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return uploadError("not_image", 400);
  }
  if (!(file instanceof Blob)) return uploadError("not_image", 400);
  if (file.size > MAX_UPLOAD_BYTES) return uploadError("too_large", 413);
  try {
    return await processImage(Buffer.from(await file.arrayBuffer()), kind);
  } catch (error) {
    if (error instanceof UploadError) return uploadError(error.code, error.code === "too_large" ? 413 : 400);
    console.error("[uploads] processing failed", error);
    return uploadError("internal", 500);
  }
}

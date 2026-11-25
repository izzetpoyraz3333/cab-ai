import "server-only";
import { timingSafeEqual } from "node:crypto";
import { GenerationError } from "@/lib/ai/errors";
import { getServerEnv } from "@/lib/env/server";

/**
 * Guard for POST /api/cron/* (called by a scheduler such as cPanel cron with curl):
 * 404 unless CRON_SECRET is set, 401 unless "Authorization: Bearer <CRON_SECRET>" matches
 * (constant-time comparison).
 */
export function requireCronSecret(request: Request) {
  const secret = getServerEnv().CRON_SECRET;
  if (!secret) throw new GenerationError("not_found");
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new GenerationError("unauthorized");
}

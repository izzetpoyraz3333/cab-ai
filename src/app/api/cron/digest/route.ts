import { timingSafeEqual } from "node:crypto";
import { GenerationError } from "@/lib/ai/errors";
import { sendWeeklyDigests } from "@/lib/email/digest";
import { getServerEnv } from "@/lib/env/server";
import { handleRoute, jsonOk } from "@/lib/http";

/*
 * Weekly digest trigger for an external scheduler (cron, systemd timer, GitHub Actions…):
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/digest
 * Disabled (404) unless CRON_SECRET is set. Safe to call more often than weekly: each member
 * gets at most one digest every six days.
 */

function authorised(request: Request, secret: string) {
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const POST = handleRoute(async (request) => {
  const secret = getServerEnv().CRON_SECRET;
  if (!secret) throw new GenerationError("not_found");
  if (!authorised(request, secret)) throw new GenerationError("unauthorized");
  return jsonOk(await sendWeeklyDigests());
});

import { sendWeeklyDigests } from "@/lib/email/digest";
import { handleRoute, jsonOk } from "@/lib/http";
import { requireCronSecret } from "@/lib/security/cron";

/*
 * Weekly digest trigger for an external scheduler (cron, systemd timer, GitHub Actions…):
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/digest
 * Disabled (404) unless CRON_SECRET is set. Safe to call more often than weekly: each member
 * gets at most one digest every six days.
 */
export const POST = handleRoute(async (request) => {
  requireCronSecret(request);
  return jsonOk(await sendWeeklyDigests());
});

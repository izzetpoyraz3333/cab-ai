import { GenerationError } from "@/lib/ai/errors";
import { createOnlineBackup } from "@/lib/backup";
import { handleRoute, jsonOk } from "@/lib/http";
import { requireCronSecret } from "@/lib/security/cron";

/*
 * Daily backup trigger for hosting without a shell (cPanel cron):
 *   curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/backup
 * Embedded database only (with DATABASE_URL, back up PostgreSQL with pg_dump).
 */
export const POST = handleRoute(async (request) => {
  requireCronSecret(request);
  const result = await createOnlineBackup();
  if (!result) throw new GenerationError("feature_unavailable");
  return jsonOk(result);
});

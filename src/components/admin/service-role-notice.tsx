import { connection } from "next/server";
import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { isServiceRoleConfigured } from "@/lib/supabase/admin";

/** Evaluated per request (not at build time) so it reflects the running server's environment. */
export async function ServiceRoleNotice() {
  await connection();
  if (isServiceRoleConfigured()) return null;
  const { t } = await getT();
  return (
    <Alert tone="warning" className="mb-6">
      <AlertTriangle />
      <p>
        <span className="font-medium">{t.status.serviceRoleMissing}</span> {t.status.serviceRoleMissingBody}
      </p>
    </Alert>
  );
}

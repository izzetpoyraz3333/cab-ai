import { connection } from "next/server";
import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/surfaces";
import { isServiceRoleConfigured } from "@/lib/supabase/admin";

/** Evaluated per request (not at build time) so it reflects the running server's environment. */
export async function ServiceRoleNotice() {
  await connection();
  if (isServiceRoleConfigured()) return null;
  return (
    <Alert tone="warning" className="mb-6">
      <AlertTriangle />
      <p>
        <span className="font-medium">SUPABASE_SERVICE_ROLE_KEY is not set.</span> Admin data and AI credit accounting
        are unavailable until it is added to the server environment.
      </p>
    </Alert>
  );
}

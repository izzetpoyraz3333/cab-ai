import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import type { Database } from "./database.types";

export class ServiceRoleNotConfiguredError extends Error {
  constructor() {
    super("SUPABASE_SERVICE_ROLE_KEY is not set");
    this.name = "ServiceRoleNotConfiguredError";
  }
}

export function isServiceRoleConfigured() {
  return Boolean(getServerEnv().SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Service-role client: bypasses RLS. Only call it after the caller's identity and
 * permissions have been verified, and always pass ids derived from the session.
 */
export function createAdminClient() {
  const serviceKey = getServerEnv().SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new ServiceRoleNotConfiguredError();
  const { url } = getSupabasePublicConfig();
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

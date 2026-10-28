import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  planId: string;
  isSuspended: boolean;
  isAdmin: boolean;
};

/**
 * Data Access Layer entry point. Verifies the JWT (getClaims validates the signature),
 * then loads the profile and admin flag. Deduplicated per request with React.cache.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Always touch the request first so auth state is never baked into a prerendered page,
  // even when the app was built without Supabase configured.
  await cookies();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const [profileResult, adminResult] = await Promise.all([
    supabase.from("profiles").select("email, display_name, plan_id, is_suspended").eq("id", claims.sub).maybeSingle(),
    supabase.rpc("is_admin"),
  ]);
  const profile = profileResult.data;

  return {
    id: claims.sub,
    email: profile?.email ?? (typeof claims.email === "string" ? claims.email : null),
    displayName: profile?.display_name ?? null,
    planId: profile?.plan_id ?? "free",
    isSuspended: profile?.is_suspended ?? false,
    isAdmin: adminResult.data === true,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Server-verified admin check. Hiding links in the UI is not authorization — this is. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/forbidden");
  return user;
}

export function displayNameFor(user: Pick<SessionUser, "displayName" | "email">) {
  return user.displayName ?? user.email?.split("@")[0] ?? "there";
}

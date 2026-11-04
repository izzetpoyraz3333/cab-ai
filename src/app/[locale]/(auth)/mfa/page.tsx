import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-shell";
import { MfaPanel } from "@/components/auth/mfa-panel";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSessionUser, isFreshMfa } from "@/lib/auth/session";
import { asService, one } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.mfa.metaTitle, robots: { index: false } };
}

export default async function MfaPage(props: PageProps<"/[locale]/mfa">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <MfaBody searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MfaBody({ searchParams }: Pick<PageProps<"/[locale]/mfa">, "searchParams">) {
  const [params, user, { t }] = await Promise.all([searchParams, getSessionUser(), getT()]);
  if (!user) redirect("/login?next=/mfa");

  const stepUp = params.stepup === "1";
  const next = safeRedirectPath(params.next, user.isAdmin ? "/admin" : "/dashboard");
  // Nothing to do: already verified (and fresh enough for a step-up request).
  if (user.aal === "aal2" && (!stepUp || isFreshMfa(user))) redirect(next);

  const factor = await asService((tx) =>
    one<{ id: string; factor_type: "totp" | "email" }>(tx, "select id, factor_type from auth.mfa_factors where user_id = $1 and status = 'verified' limit 1", [
      user.id,
    ]),
  );
  const verified = factor?.id ?? null;

  return (
    <>
      <AuthHeading title={verified ? t.mfa.verifyTitle : t.mfa.enrollTitle} description={user.email ?? ""} />
      <MfaPanel factorId={verified} factorType={factor?.factor_type ?? null} email={user.email} next={next} stepUp={stepUp} adminRequired={user.isAdmin} />
    </>
  );
}

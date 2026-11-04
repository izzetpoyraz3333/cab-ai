import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { VerifyEmailForm } from "@/components/auth/code-forms";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { emailSchema } from "@/lib/validation/auth";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.codes.verifyMeta, robots: { index: false }, referrer: "no-referrer" };
}

export default async function VerifyEmailPage(props: PageProps<"/[locale]/verify-email">) {
  const { t } = await getT();
  return (
    <>
      <AuthHeading title={t.codes.verifyTitle} description={t.codes.verifyBody} />
      <AuthConfigNotice />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ searchParams }: Pick<PageProps<"/[locale]/verify-email">, "searchParams">) {
  const [params, { t }] = await Promise.all([searchParams, getT()]);
  const email = emailSchema.safeParse(params.email);
  if (!email.success) {
    return (
      <p className="text-sm text-muted">
        {t.codes.missingEmail}{" "}
        <Link href="/login" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
          {t.auth.backToSignIn}
        </Link>
      </p>
    );
  }
  return <VerifyEmailForm email={email.data} next={safeRedirectPath(params.next)} />;
}

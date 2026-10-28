import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.resetMeta, robots: { index: false }, referrer: "no-referrer" };
}

export default async function ResetPasswordPage(props: PageProps<"/[locale]/reset-password">) {
  const { t } = await getT();
  return (
    <>
      <AuthHeading title={t.auth.resetTitle} description={t.auth.resetBody} />
      <AuthConfigNotice />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <ResetBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function ResetBody({ searchParams }: Pick<PageProps<"/[locale]/reset-password">, "searchParams">) {
  // The emailed link carries a single-use token; it is checked (and consumed) on submit.
  const [{ token }, { t }] = await Promise.all([searchParams, getT()]);
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,200}$/.test(token)) {
    return (
      <Alert tone="danger">
        <AlertCircle />
        <div>
          <p>{t.auth.resetInvalid}</p>
          <Link href="/forgot-password" className="mt-2 inline-block text-accent-text hover:underline">
            {t.auth.requestNewLink}
          </Link>
        </div>
      </Alert>
    );
  }
  return <ResetPasswordForm token={token} />;
}

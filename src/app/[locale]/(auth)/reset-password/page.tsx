import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.resetMeta };
}

export default async function ResetPasswordPage() {
  const { t } = await getT();
  return (
    <>
      <AuthHeading title={t.auth.resetTitle} description={t.auth.resetBody} />
      <AuthConfigNotice />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <ResetBody />
      </Suspense>
    </>
  );
}

async function ResetBody() {
  // The reset email link signs the user in via /auth/callback before landing here.
  const [user, { t }] = await Promise.all([getSessionUser(), getT()]);
  if (!user) {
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
  return <ResetPasswordForm />;
}

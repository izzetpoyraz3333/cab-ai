import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.forgotMeta };
}

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <>
      <AuthHeading title={t.auth.forgotTitle} description={t.auth.forgotBody} />
      <AuthConfigNotice />
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-muted">
        {t.auth.remembered}{" "}
        <Link href="/login" className="text-accent-text hover:underline">
          {t.auth.backToSignIn}
        </Link>
      </p>
    </>
  );
}

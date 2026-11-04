import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth/session";
import { isGoogleConfigured } from "@/lib/env/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.registerMeta };
}

export default async function RegisterPage() {
  const { t } = await getT();
  return (
    <>
      <AuthHeading
        title={t.auth.registerTitle}
        description={
          <>
            {t.auth.registerPrompt}{" "}
            <Link href="/login" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
              {t.auth.registerPromptLink}
            </Link>
          </>
        }
      />
      <AuthConfigNotice />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <RegisterBody />
      </Suspense>
    </>
  );
}

async function RegisterBody() {
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <>
      <OAuthButtons enabled={isGoogleConfigured()} />
      <RegisterForm />
    </>
  );
}

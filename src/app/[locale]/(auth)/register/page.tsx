import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { getT } from "@/i18n/server";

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
            <Link href="/login" className="text-accent-text hover:underline">
              {t.auth.registerPromptLink}
            </Link>
          </>
        }
      />
      <AuthConfigNotice />
      <RegisterForm />
    </>
  );
}

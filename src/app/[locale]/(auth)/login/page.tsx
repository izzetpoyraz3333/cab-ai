import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.loginMeta };
}

export default async function LoginPage(props: PageProps<"/[locale]/login">) {
  const { t } = await getT();
  return (
    <>
      <AuthHeading
        title={t.auth.loginTitle}
        description={
          <>
            {t.auth.loginPrompt}{" "}
            <Link href="/register" className="text-accent-text hover:underline">
              {t.auth.loginPromptLink}
            </Link>
          </>
        }
      />
      <AuthConfigNotice />
      <Suspense fallback={<FormSkeleton />}>
        <LoginBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function LoginBody({ searchParams }: Pick<PageProps<"/[locale]/login">, "searchParams">) {
  const [params, { t }] = await Promise.all([searchParams, getT()]);
  const error = params.error === "link_invalid" ? t.auth.linkInvalid : undefined;
  return (
    <>
      {error && (
        <Alert tone="danger" className="mb-4">
          <AlertCircle />
          <p>{error}</p>
        </Alert>
      )}
      <LoginForm next={safeRedirectPath(params.next)} />
    </>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-10" />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { ClearPrivateOfflineCopies } from "@/components/layout/service-worker";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { isGoogleConfigured } from "@/lib/env/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.auth.loginMeta };
}

export default async function LoginPage(props: PageProps<"/[locale]/login">) {
  const { t } = await getT();
  return (
    <>
      <ClearPrivateOfflineCopies />
      <AuthHeading
        title={t.auth.loginTitle}
        description={
          <>
            {t.auth.loginPrompt}{" "}
            <Link href="/register" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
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
  const [params, user, { t }] = await Promise.all([searchParams, getSessionUser(), getT()]);
  const next = safeRedirectPath(params.next);
  // Already signed in: finish a pending 2FA step or go straight on.
  if (user) redirect(user.mfaPending ? `/mfa?next=${encodeURIComponent(next)}` : next);
  const errors: Record<string, string> = {
    link_invalid: t.auth.linkInvalid,
    oauth_failed: t.auth.oauthFailed,
    google_unavailable: t.auth.googleUnavailable,
    google_unverified: t.auth.googleUnverified,
    too_many: t.auth.tooMany,
    banned: t.auth.banned,
  };
  const error = typeof params.error === "string" ? errors[params.error] : undefined;
  return (
    <>
      {params.deleted === "1" && (
        <Alert tone="success" className="mb-4">
          <CheckCircle2 />
          <p>{t.account.deletedNotice}</p>
        </Alert>
      )}
      {params.verified === "1" && (
        <Alert tone="success" className="mb-4">
          <CheckCircle2 />
          <p>{t.auth.verified}</p>
        </Alert>
      )}
      {error && (
        <Alert tone="danger" className="mb-4">
          <AlertCircle />
          <p>{error}</p>
        </Alert>
      )}
      <OAuthButtons next={next} enabled={isGoogleConfigured()} />
      <LoginForm next={next} />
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

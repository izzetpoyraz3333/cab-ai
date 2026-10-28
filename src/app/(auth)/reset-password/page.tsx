import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Choose a new password" description="Pick something you haven't used for this account before." />
      <AuthConfigNotice />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <ResetBody />
      </Suspense>
    </>
  );
}

async function ResetBody() {
  // The reset email link signs the user in via /auth/callback before landing here.
  const user = await getSessionUser();
  if (!user) {
    return (
      <Alert tone="danger">
        <AlertCircle />
        <div>
          <p>This reset link is invalid or has expired.</p>
          <Link href="/forgot-password" className="mt-2 inline-block text-accent-text hover:underline">
            Request a new link
          </Link>
        </div>
      </Alert>
    );
  }
  return <ResetPasswordForm />;
}

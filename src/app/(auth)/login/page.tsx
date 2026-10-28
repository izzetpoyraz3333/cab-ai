import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { safeRedirectPath } from "@/lib/auth/redirect";

export const metadata: Metadata = { title: "Sign in" };

const errorMessages: Record<string, string> = {
  link_invalid: "That link is invalid or has expired. Request a new one or sign in below.",
};

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <>
      <AuthHeading
        title="Welcome back"
        description={
          <>
            New to VYRA?{" "}
            <Link href="/register" className="text-accent-text hover:underline">
              Create an account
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

async function LoginBody({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? errorMessages[params.error] : undefined;
  const next = safeRedirectPath(params.next);
  return (
    <>
      {error && (
        <Alert tone="danger" className="mb-4">
          <AlertCircle />
          <p>{error}</p>
        </Alert>
      )}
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

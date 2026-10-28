import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/auth-forms";
import { AuthConfigNotice, AuthHeading } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeading
        title="Create your workspace"
        description={
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-accent-text hover:underline">
              Sign in
            </Link>
          </>
        }
      />
      <AuthConfigNotice />
      <RegisterForm />
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangePasswordForm } from "@/components/auth/auth-forms";
import { SignOutEverywhereButton } from "@/components/settings/settings-forms";
import { TwoFactorCard } from "@/components/settings/two-factor-card";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth/session";
import { asService, one } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.settings.securityMeta };
}

export default async function SecuritySettingsPage() {
  const { t } = await getT();
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <Suspense fallback={<Skeleton className="h-14 rounded-lg" />}>
          <TwoFactor />
        </Suspense>
      </Card>
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{t.settings.changePassword}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{t.settings.changePasswordBody}</p>
        <Suspense fallback={<Skeleton className="h-48 rounded-lg" />}>
          <ChangePassword />
        </Suspense>
      </Card>
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{t.settings.sessions}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{t.settings.sessionsBody}</p>
        <SignOutEverywhereButton />
      </Card>
    </div>
  );
}

async function TwoFactor() {
  const user = await requireUser();
  const factor = user.mfaEnrolled
    ? await asService((tx) => one<{ factor_type: "totp" | "email" }>(tx, "select factor_type from auth.mfa_factors where user_id = $1 and status = 'verified' limit 1", [user.id]))
    : null;
  return <TwoFactorCard enrolled={user.mfaEnrolled} method={factor?.factor_type ?? null} isAdmin={user.isAdmin} />;
}

async function ChangePassword() {
  const user = await requireUser();
  // Google-only accounts have no password yet; they can set one without a current password.
  const row = await asService((tx) =>
    one<{ has_password: boolean }>(tx, "select password_hash is not null as has_password from auth.users where id = $1", [user.id]),
  );
  return <ChangePasswordForm hasPassword={row?.has_password ?? true} />;
}

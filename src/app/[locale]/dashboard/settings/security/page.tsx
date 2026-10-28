import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { SignOutEverywhereButton } from "@/components/settings/settings-forms";
import { Card } from "@/components/ui/surfaces";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.settings.securityMeta };
}

export default async function SecuritySettingsPage() {
  const { t } = await getT();
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{t.settings.changePassword}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{t.settings.changePasswordBody}</p>
        <ResetPasswordForm />
      </Card>
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{t.settings.sessions}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{t.settings.sessionsBody}</p>
        <SignOutEverywhereButton />
      </Card>
    </div>
  );
}

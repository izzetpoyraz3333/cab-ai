import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { SignOutEverywhereButton } from "@/components/settings/settings-forms";
import { Card } from "@/components/ui/surfaces";

export const metadata: Metadata = { title: "Security settings" };

export default function SecuritySettingsPage() {
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">Change password</h2>
        <p className="mt-1 mb-5 text-sm text-muted">Use at least 8 characters with a letter and a number.</p>
        <ResetPasswordForm />
      </Card>
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">Sessions</h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          Signed in on a shared or lost device? End every session, including this one.
        </p>
        <SignOutEverywhereButton />
      </Card>
    </div>
  );
}

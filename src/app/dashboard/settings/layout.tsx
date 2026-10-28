import { PageHeader } from "@/components/ui/feedback";
import { SettingsTabs } from "@/components/settings/settings-tabs";

export default function SettingsLayout({ children }: LayoutProps<"/dashboard/settings">) {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Manage your profile and account security." />
      <SettingsTabs />
      {children}
    </div>
  );
}

import { PageHeader } from "@/components/ui/feedback";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { getT } from "@/i18n/server";

export default async function SettingsLayout({ children }: LayoutProps<"/[locale]/dashboard/settings">) {
  const { t } = await getT();
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.settings.title} description={t.settings.description} />
      <SettingsTabs />
      {children}
    </div>
  );
}

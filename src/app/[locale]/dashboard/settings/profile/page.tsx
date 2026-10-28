import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { ProfileForm } from "@/components/settings/settings-forms";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getProfile } from "@/lib/data/workspace";
import { fmt } from "@/i18n";
import { formatDate } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.settings.profileMeta };
}

export default function ProfileSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
      <ProfileBody />
    </Suspense>
  );
}

async function ProfileBody() {
  const [profile, { t, locale }] = await Promise.all([getProfile(), getT()]);
  if (!profile) return <p className="text-sm text-muted">{t.settings.profileError}</p>;
  return (
    <Card className="p-6">
      <ProfileForm displayName={profile.display_name ?? ""} email={profile.email ?? ""} locale={profile.locale} />
      <p className="mt-6 border-t border-border pt-4 text-xs text-subtle">{fmt(t.settings.memberSince, { date: formatDate(profile.created_at, locale) })}</p>
    </Card>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileForm } from "@/components/settings/settings-forms";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getProfile } from "@/lib/data/workspace";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile settings" };

export default function ProfileSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
      <ProfileBody />
    </Suspense>
  );
}

async function ProfileBody() {
  const profile = await getProfile();
  if (!profile) return <p className="text-sm text-muted">Your profile couldn&apos;t be loaded.</p>;
  return (
    <Card className="p-6">
      <ProfileForm displayName={profile.display_name ?? ""} email={profile.email ?? ""} locale={profile.locale} />
      <p className="mt-6 border-t border-border pt-4 text-xs text-subtle">Member since {formatDate(profile.created_at)}</p>
    </Card>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteAccountDialog, DigestToggle, ExportDataButton } from "@/components/settings/privacy-forms";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { requireUser, withUser } from "@/lib/auth/session";
import { asService, one } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.account.privacyMeta };
}

export default async function PrivacySettingsPage() {
  const { t } = await getT();
  const a = t.account;
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{a.exportTitle}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{a.exportBody}</p>
        <ExportDataButton />
      </Card>
      <Card className="flex items-start justify-between gap-6 p-6">
        <div>
          <h2 className="text-[15px] font-semibold">{a.digestTitle}</h2>
          <p className="mt-1 text-sm text-muted">{a.digestBody}</p>
        </div>
        <Suspense fallback={<Skeleton className="h-6 w-11 rounded-full" />}>
          <DigestSection />
        </Suspense>
      </Card>
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold">{a.rightsTitle}</h2>
        <p className="mt-1 text-sm text-muted">
          {a.rightsBody}{" "}
          <Link href="/privacy" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
            {a.readPolicy}
          </Link>
        </p>
      </Card>
      <Card className="border-danger/40 p-6">
        <h2 className="text-[15px] font-semibold text-danger">{a.dangerZone}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{a.deleteIntro}</p>
        <Suspense fallback={<Skeleton className="h-10 w-40 rounded-lg" />}>
          <DeleteSection />
        </Suspense>
      </Card>
    </div>
  );
}

async function DigestSection() {
  const row = await withUser((tx, user) => one<{ digest_opt_in: boolean }>(tx, "select digest_opt_in from public.profiles where id = $1", [user.id]));
  return <DigestToggle initial={row?.digest_opt_in ?? false} />;
}

async function DeleteSection() {
  const user = await requireUser();
  const row = await asService((tx) =>
    one<{ has_password: boolean }>(tx, "select password_hash is not null as has_password from auth.users where id = $1", [user.id]),
  );
  return <DeleteAccountDialog email={user.email} hasPassword={row?.has_password ?? true} />;
}

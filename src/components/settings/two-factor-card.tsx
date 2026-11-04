"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { disableTotp } from "@/lib/actions/mfa";

export function TwoFactorCard({ enrolled, method, isAdmin }: { enrolled: boolean; method: "totp" | "email" | null; isAdmin: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const s = t.settings;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        {enrolled ? <ShieldCheck className="mt-0.5 size-5 text-success" aria-hidden /> : <ShieldOff className="mt-0.5 size-5 text-warning" aria-hidden />}
        <div>
          <p className="text-sm font-medium">
            {s.twoFactor} {enrolled ? <Badge tone="success">{t.admin.mfaOn}</Badge> : <Badge tone="warning">{t.admin.mfaOff}</Badge>}
          </p>
          <p className="mt-1 text-sm text-muted">{enrolled ? s.twoFactorOn : s.twoFactorOff}</p>
          {enrolled && method && <p className="mt-1 text-xs text-subtle">{method === "email" ? t.codes.methodInUseEmail : t.codes.methodInUseApp}</p>}
          {!enrolled && <p className="mt-1 text-xs text-subtle">{t.codes.methodsHint}</p>}
          {enrolled && isAdmin && <p className="mt-1 text-xs text-subtle">{s.adminCannotDisable}</p>}
        </div>
      </div>
      {enrolled ? (
        !isAdmin && (
          <ConfirmDialog
            trigger={<Button variant="secondary">{s.disable2fa}</Button>}
            title={s.disableTitle}
            description={s.disableBody}
            confirmLabel={s.disable2fa}
            destructive
            onConfirm={async () => {
              const result = await disableTotp();
              if (!result.ok) {
                toast.error(result.error);
                return false;
              }
              toast.success(s.disabledToast);
              router.refresh();
            }}
          />
        )
      ) : (
        <Button asChild>
          <Link href="/mfa?next=/dashboard/settings/security">{s.enable2fa}</Link>
        </Button>
      )}
    </div>
  );
}

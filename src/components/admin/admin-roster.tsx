"use client";

import { useState, useTransition } from "react";
import { ShieldCheck, ShieldOff, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/form-controls";
import { Badge } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { grantAdmin, revokeAdmin } from "@/lib/actions/admin";

type AdminEntry = { user_id: string; email: string | null; granted_at: string; mfa: boolean };

export function AdminRoster({ admins, currentUserId }: { admins: AdminEntry[]; currentUserId: string }) {
  const { t, fmt, locale } = useI18n();
  const a = t.admin;
  const [email, setEmail] = useState("");
  const [pending, startTransition] = useTransition();

  function grant(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await grantAdmin(email);
      if (!result.ok) return void toast.error(result.error);
      toast.success(a.granted);
      setEmail("");
    });
  }

  return (
    <div className="space-y-6">
      <ul className="divide-y divide-border">
        {admins.map((entry) => (
          <li key={entry.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {entry.email ?? entry.user_id.slice(0, 8)}{" "}
                {entry.user_id === currentUserId && <Badge tone="accent">{a.you}</Badge>}
              </p>
              <p className="text-xs text-subtle">{fmt(a.grantedOn, { date: formatDate(entry.granted_at, locale) })}</p>
            </div>
            <div className="flex items-center gap-2">
              {entry.mfa ? (
                <Badge tone="success">
                  <ShieldCheck /> {a.mfaOn}
                </Badge>
              ) : (
                <Badge tone="warning">
                  <ShieldOff /> {a.mfaOff}
                </Badge>
              )}
              {entry.user_id !== currentUserId && (
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
                      {a.revoke}
                    </Button>
                  }
                  title={a.revokeTitle}
                  description={a.revokeBody}
                  confirmLabel={a.revoke}
                  destructive
                  onConfirm={async () => {
                    const result = await revokeAdmin(entry.user_id);
                    if (!result.ok) {
                      toast.error(result.error);
                      return false;
                    }
                    toast.success(a.revoked);
                  }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={grant} className="rounded-lg border border-border bg-bg-subtle p-4">
        <p className="text-sm font-medium">{a.grantTitle}</p>
        <p className="mt-1 mb-3 text-xs text-muted">{a.grantBody}</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label={a.grantEmail} htmlFor="grant-email" className="flex-1">
            <Input id="grant-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Button type="submit" loading={pending} disabled={!email.includes("@")}>
            <UserPlus /> {a.grant}
          </Button>
        </div>
      </form>
    </div>
  );
}

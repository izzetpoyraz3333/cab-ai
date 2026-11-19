"use client";

import Link from "next/link";
import { ChevronsUpDown, LayoutDashboard, LogOut, Settings, Shield } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { signOut } from "@/lib/actions/auth";
import { clearPrivateOfflineCopies } from "./service-worker";
import { cn } from "@/lib/utils";

type AccountMenuProps = {
  name: string;
  email: string | null;
  isAdmin: boolean;
  usage: { used: number; limit: number; planId: string } | null;
  inAdmin?: boolean;
};

export function AccountMenu({ name, email, isAdmin, usage, inAdmin = false }: AccountMenuProps) {
  const { t, fmt, locale } = useI18n();
  const initials = name.slice(0, 2).toLocaleUpperCase(locale);
  const pct = usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  const planName = usage ? ((t.plans as Record<string, { name: string }>)[usage.planId]?.name ?? usage.planId) : "";
  return (
    <div className="space-y-3">
      {usage && (
        <Link href="/dashboard/usage" className="block rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">{fmt(t.account.planCredits, { plan: planName })}</span>
            <span className="font-medium tabular-nums">{fmt(t.account.creditsLeft, { n: formatNumber(Math.max(0, usage.limit - usage.used), locale) })}</span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised"
            role="progressbar"
            aria-label={t.account.creditsUsedLabel}
            aria-valuemin={0}
            aria-valuemax={usage.limit}
            aria-valuenow={usage.used}
          >
            <div
              className={cn("h-full rounded-full transition-[width]", pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-accent")}
              style={{ width: `${pct}%` }}
            />
          </div>
        </Link>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-hover data-[state=open]:bg-surface-hover">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-highlight to-accent text-xs font-semibold text-white">
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{name}</span>
            {email && <span className="block truncate text-xs text-subtle">{email}</span>}
          </span>
          <ChevronsUpDown className="size-4 text-subtle" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-60">
          <DropdownMenuLabel>{fmt(t.account.signedInAs, { who: email ?? name })}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href="/dashboard/settings/profile">
              <Settings /> {t.account.settings}
            </Link>
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem asChild>
              {inAdmin ? (
                <Link href="/dashboard">
                  <LayoutDashboard /> {t.account.backToWorkspace}
                </Link>
              ) : (
                <Link href="/admin">
                  <Shield /> {t.account.adminPanel}
                </Link>
              )}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => void clearPrivateOfflineCopies().then(() => signOut())}>
            <LogOut /> {t.account.signOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

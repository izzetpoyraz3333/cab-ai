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
import { signOut } from "@/lib/actions/auth";
import { cn, formatNumber } from "@/lib/utils";

type AccountMenuProps = {
  name: string;
  email: string | null;
  isAdmin: boolean;
  usage: { used: number; limit: number; planName: string } | null;
  inAdmin?: boolean;
};

export function AccountMenu({ name, email, isAdmin, usage, inAdmin = false }: AccountMenuProps) {
  const initials = name.slice(0, 2).toUpperCase();
  const pct = usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  return (
    <div className="space-y-3">
      {usage && (
        <Link href="/dashboard/usage" className="block rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">{usage.planName} plan credits</span>
            <span className="font-medium tabular-nums">
              {formatNumber(Math.max(0, usage.limit - usage.used))} left
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised"
            role="progressbar"
            aria-label="Credits used this month"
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
          <DropdownMenuLabel>Signed in as {email ?? name}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href="/dashboard/settings/profile">
              <Settings /> Settings
            </Link>
          </DropdownMenuItem>
          {isAdmin &&
            (inAdmin ? (
              <DropdownMenuItem asChild>
                <Link href="/dashboard">
                  <LayoutDashboard /> Back to workspace
                </Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link href="/admin">
                  <Shield /> Admin panel
                </Link>
              </DropdownMenuItem>
            ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => void signOut()}>
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

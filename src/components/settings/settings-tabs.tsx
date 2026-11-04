"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

const tabs = [
  { key: "profile", href: "/dashboard/settings/profile" },
  { key: "security", href: "/dashboard/settings/security" },
  { key: "privacy", href: "/dashboard/settings/privacy" },
] as const;

export function SettingsTabs() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t.settings.sections} className="mb-8 flex gap-1 border-b border-border">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors",
              active ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
            )}
          >
            {t.settings[tab.key]}
          </Link>
        );
      })}
    </nav>
  );
}

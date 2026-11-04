"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Button } from "@/components/ui/button";
import { marketingNavigation } from "@/config/navigation";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/**
 * The pathname only highlights the active link and closes the mobile menu on navigation.
 * Reading it suspends on dynamic routes (Cache Components), so the header first renders
 * without it and the highlight streams in.
 */
type Slots = {
  /** Desktop account area (sign-in buttons, or the signed-in user's shortcut). */
  account: React.ReactNode;
  /** Same for the mobile menu. */
  mobileAccount: React.ReactNode;
};

export function SiteHeader(slots: Slots) {
  return (
    <Suspense fallback={<HeaderView pathname={null} {...slots} />}>
      <HeaderWithPathname {...slots} />
    </Suspense>
  );
}

function HeaderWithPathname(slots: Slots) {
  return <HeaderView pathname={usePathname()} {...slots} />;
}

function HeaderView({ pathname, account, mobileAccount }: { pathname: string | null } & Slots) {
  const { t } = useI18n();
  // The menu remembers the path it was opened on, so navigating anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-colors duration-200",
        scrolled || open ? "border-border bg-bg/85 backdrop-blur-md" : "border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav aria-label={t.marketing.header.main} className="hidden items-center gap-1 md:flex">
          {marketingNavigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn("rounded-md px-3 py-2 text-sm text-muted transition-colors hover:text-text", pathname === item.href && "text-text")}
            >
              {t.nav.marketing[item.key]}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <LanguageSwitcher />
          {account}
        </div>
        <div className="flex items-center gap-1 md:hidden">
          <LanguageSwitcher compact />
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? t.marketing.header.closeMenu : t.marketing.header.openMenu}
            onClick={() => setOpenOn(open ? null : pathname)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            aria-label={t.marketing.header.mobile}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border md:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-4">
              {marketingNavigation.map((item) => (
                <Link key={item.href} href={item.href} className="rounded-md px-3 py-2.5 text-[15px] text-muted hover:bg-surface hover:text-text">
                  {t.nav.marketing[item.key]}
                </Link>
              ))}
              <div className="mt-3">{mobileAccount}</div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

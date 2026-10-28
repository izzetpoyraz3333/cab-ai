"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/surfaces";
import { adminNavigation, appNavigation, isActive, type NavGroup } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";

// Sidebar collapse preference: a per-browser convenience kept in localStorage.
const COLLAPSE_KEY = "vyra.sidebar.collapsed";
const COLLAPSE_EVENT = "vyra:sidebar";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    /* storage unavailable: the toggle still works for this render via the event */
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

type AppShellProps = {
  /** Which navigation to show. Passed as a key because icon components can't cross the server/client boundary. */
  section: "app" | "admin";
  /** Server-rendered account block (avatar menu + credit meter), streamed in. */
  account: React.ReactNode;
  homeHref?: string;
  badge?: string;
  children: React.ReactNode;
};

export function AppShell({ section, account, homeHref = "/dashboard", badge, children }: AppShellProps) {
  const navigation = section === "admin" ? adminNavigation : appNavigation;
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggleCollapsed() {
    writeCollapsed(!collapsed);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 lg:flex",
          collapsed ? "w-[68px]" : "w-64",
        )}
      >
        <div className={cn("flex h-16 items-center", collapsed ? "justify-center" : "justify-between px-4")}>
          {collapsed ? (
            <Link href={homeHref} aria-label="VYRA AI home" className="rounded-md">
              <LogoMark />
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Logo href={homeHref} />
              {badge && <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">{badge}</span>}
            </div>
          )}
        </div>
        <div className={cn("px-3", collapsed && "px-2")}>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={cn(
              "flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-surface text-sm text-subtle transition-colors hover:border-border-strong hover:text-muted",
              collapsed ? "justify-center" : "px-3",
            )}
            aria-label="Search and commands"
          >
            <Search className="size-4" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Search…</span>
                <Kbd>Ctrl K</Kbd>
              </>
            )}
          </button>
        </div>
        <SidebarNav navigation={navigation} collapsed={collapsed} />
        <div className={cn("border-t border-border p-3", collapsed && "px-2")}>
          {!collapsed && account}
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleCollapsed}
            className={cn("mt-2 w-full text-subtle", collapsed ? "justify-center px-0" : "justify-start")}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && "Collapse"}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur-md lg:hidden">
          <Logo href={homeHref} />
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Search and commands" onClick={() => setPaletteOpen(true)}>
              <Search />
            </Button>
            <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
              <DialogPrimitive.Trigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open navigation">
                  <Menu />
                </Button>
              </DialogPrimitive.Trigger>
              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-fade-in" />
                <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(320px,86vw)] flex-col border-r border-border bg-sidebar data-[state=open]:animate-fade-in">
                  <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">Application sections</DialogPrimitive.Description>
                  <div className="flex h-14 items-center justify-between px-4">
                    <Logo href={homeHref} />
                    <DialogPrimitive.Close asChild>
                      <Button variant="ghost" size="icon" aria-label="Close navigation">
                        <X />
                      </Button>
                    </DialogPrimitive.Close>
                  </div>
                  <SidebarNav navigation={navigation} collapsed={false} onNavigate={() => setDrawerOpen(false)} />
                  <div className="border-t border-border p-3">{account}</div>
                </DialogPrimitive.Content>
              </DialogPrimitive.Portal>
            </DialogPrimitive.Root>
          </div>
        </header>
        <main id="main" className="flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} navigation={navigation} />
    </div>
  );
}

type SidebarNavProps = { navigation: NavGroup[]; collapsed: boolean; onNavigate?: () => void };

/**
 * The pathname is request data on dynamic routes, so only the active-state highlighting
 * suspends; the fallback renders the same links without highlighting.
 */
function SidebarNav(props: SidebarNavProps) {
  return (
    <Suspense fallback={<NavList {...props} pathname="" />}>
      <ActiveNavList {...props} />
    </Suspense>
  );
}

function ActiveNavList(props: SidebarNavProps) {
  const pathname = usePathname();
  return <NavList {...props} pathname={pathname} />;
}

function NavList({ navigation, collapsed, onNavigate, pathname }: SidebarNavProps & { pathname: string }) {
  return (
    <nav aria-label="Application" className="flex-1 overflow-y-auto px-3 py-4">
      {navigation.map((group) => (
        <div key={group.label} className="mb-5 last:mb-0">
          {!collapsed && (
            <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-subtle uppercase">{group.label}</p>
          )}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group flex h-9 items-center gap-2.5 rounded-lg text-sm transition-colors",
                      collapsed ? "justify-center" : "px-2.5",
                      active
                        ? "bg-accent-soft text-text"
                        : "text-muted hover:bg-surface-hover hover:text-text",
                    )}
                  >
                    <item.icon
                      className={cn("size-4 shrink-0", active ? "text-accent-text" : "text-subtle group-hover:text-muted")}
                      aria-hidden
                    />
                    {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

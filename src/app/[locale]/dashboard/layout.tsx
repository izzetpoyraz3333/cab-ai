import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { LiveNotifications } from "@/components/layout/live-notifications";
import { SidebarAccount, SidebarAccountSkeleton } from "@/components/layout/sidebar-account";

/**
 * The shell is static and prerenders instantly; the session-dependent account block
 * streams in behind its own boundary. Pages verify the session themselves.
 */
export default function DashboardLayout({ children }: LayoutProps<"/[locale]/dashboard">) {
  return (
    <AppShell
      section="app"
      account={
        <Suspense fallback={<SidebarAccountSkeleton />}>
          <SidebarAccount />
        </Suspense>
      }
    >
      <LiveNotifications />
      {children}
    </AppShell>
  );
}

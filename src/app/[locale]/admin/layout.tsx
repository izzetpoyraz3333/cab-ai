import { Suspense } from "react";
import { ServiceRoleNotice } from "@/components/admin/service-role-notice";
import { AppShell } from "@/components/layout/app-shell";
import { SidebarAccount, SidebarAccountSkeleton } from "@/components/layout/sidebar-account";

/**
 * Admin shell. Authorization is NOT done here: every admin data function and
 * action calls requireAdmin() itself, since layouts render in parallel with pages.
 */
export default function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  return (
    <AppShell
      section="admin"
      homeHref="/admin"
      badge="Admin"
      account={
        <Suspense fallback={<SidebarAccountSkeleton />}>
          <SidebarAccount inAdmin />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <ServiceRoleNotice />
      </Suspense>
      {children}
    </AppShell>
  );
}

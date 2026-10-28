import type { Metadata } from "next";
import { StatusPage } from "@/components/layout/status-page";

export const metadata: Metadata = { title: "Access denied", robots: { index: false } };

export default function ForbiddenPage() {
  return (
    <StatusPage
      code="403"
      title="You don't have access to this area."
      description="This section is limited to administrators. If you think this is a mistake, contact your workspace owner."
      primary={{ label: "Go to dashboard", href: "/dashboard" }}
    />
  );
}

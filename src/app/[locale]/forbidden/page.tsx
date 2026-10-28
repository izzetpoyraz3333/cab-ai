import type { Metadata } from "next";
import { StatusPage } from "@/components/layout/status-page";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.status.forbiddenMeta, robots: { index: false } };
}

export default async function ForbiddenPage() {
  const { t } = await getT();
  return (
    <StatusPage
      code="403"
      title={t.status.forbiddenTitle}
      description={t.status.forbiddenBody}
      primary={{ label: t.status.goDashboard, href: "/dashboard" }}
    />
  );
}

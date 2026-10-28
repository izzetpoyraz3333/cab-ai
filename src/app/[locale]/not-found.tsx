import { StatusPage } from "@/components/layout/status-page";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return <StatusPage code="404" title={t.status.notFoundTitle} description={t.status.notFoundBody} primary={{ label: t.status.backHome, href: "/" }} />;
}

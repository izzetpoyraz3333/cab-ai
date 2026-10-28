import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.legal.privacy.title };
}

export default async function PrivacyPage() {
  const { t } = await getT();
  return <LegalPage eyebrow={t.legal.eyebrow} title={t.legal.privacy.title} draft={t.legal.draft} sections={t.legal.privacy.sections} />;
}

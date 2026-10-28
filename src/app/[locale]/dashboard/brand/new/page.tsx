import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandForm } from "@/components/brand/brand-form";
import { PageHeader } from "@/components/ui/feedback";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.brands.newMeta };
}

export default async function NewBrandPage() {
  const { t } = await getT();
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/brand" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.brands.back}
      </Link>
      <PageHeader
        title={t.brands.newTitle}
        description={t.brands.newBody}
      />
      <BrandForm />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandForm } from "@/components/brand/brand-form";
import { PageHeader } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "New brand" };

export default function NewBrandPage() {
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/brand" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Brands
      </Link>
      <PageHeader
        title="New brand profile"
        description="Only the name is required. The more you add, the more on-brand every generation becomes."
      />
      <BrandForm />
    </div>
  );
}

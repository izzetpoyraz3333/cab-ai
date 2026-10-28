import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CheckCircle2, Sparkles, Wand2 } from "lucide-react";
import { BrandDeleteButton } from "@/components/brand/brand-delete-button";
import { BrandForm } from "@/components/brand/brand-form";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { getBrand } from "@/lib/data/workspace";

export const metadata: Metadata = { title: "Brand profile" };

export default function BrandPage(props: PageProps<"/dashboard/brand/[id]">) {
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/brand" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> Brands
      </Link>
      <Suspense fallback={<Skeleton className="h-[720px] rounded-xl" />}>
        <BrandBody params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function BrandBody({ params, searchParams }: Pick<PageProps<"/dashboard/brand/[id]">, "params" | "searchParams">) {
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const brand = await getBrand(id);
  if (!brand) notFound();

  return (
    <>
      <PageHeader
        title={brand.name}
        description="Changes apply to future generations that use this brand."
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/create?brand=${brand.id}`}>
                <Sparkles /> Campaign
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/visual-lab?brand=${brand.id}`}>
                <Wand2 /> Visual
              </Link>
            </Button>
            <BrandDeleteButton brandId={brand.id} name={brand.name} />
          </>
        }
      />
      {created && (
        <Alert tone="success" className="mb-6">
          <CheckCircle2 />
          <p>Brand profile created. Select it in Campaign Studio or Visual Lab to generate on-brand content.</p>
        </Alert>
      )}
      <BrandForm key={brand.id} brand={brand} />
    </>
  );
}

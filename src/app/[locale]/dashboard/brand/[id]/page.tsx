import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CheckCircle2, Sparkles, Wand2 } from "lucide-react";
import { BrandDeleteButton } from "@/components/brand/brand-delete-button";
import { BrandGuideButton } from "@/components/brand/brand-guide-dialog";
import { BrandForm } from "@/components/brand/brand-form";
import { ImageUpload } from "@/components/settings/image-upload";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Skeleton, Card } from "@/components/ui/surfaces";
import { getBrand } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.brands.detailMeta };
}

export default async function BrandPage(props: PageProps<"/[locale]/dashboard/brand/[id]">) {
  const { t } = await getT();
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/brand" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden /> {t.brands.back}
      </Link>
      <Suspense fallback={<Skeleton className="h-[720px] rounded-xl" />}>
        <BrandBody params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function BrandBody({ params, searchParams }: Pick<PageProps<"/[locale]/dashboard/brand/[id]">, "params" | "searchParams">) {
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const [brand, { t }] = await Promise.all([getBrand(id), getT()]);
  if (!brand) notFound();

  return (
    <>
      <PageHeader
        title={brand.name}
        description={t.brands.detailBody}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/create?brand=${brand.id}`}>
                <Sparkles /> {t.brands.campaign}
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/visual-lab?brand=${brand.id}`}>
                <Wand2 /> {t.brands.visual}
              </Link>
            </Button>
            <BrandGuideButton brandId={brand.id} />
            <BrandDeleteButton brandId={brand.id} name={brand.name} />
          </>
        }
      />
      {created && (
        <Alert tone="success" className="mb-6">
          <CheckCircle2 />
          <p>{t.brands.createdNotice}</p>
        </Alert>
      )}
      <Card className="mb-6 p-5">
        <ImageUpload
          endpoint={`/api/uploads/brand-logo?brand=${brand.id}`}
          currentUrl={brand.logo_file ? `/media/logos/${brand.logo_file}` : null}
          label={t.uploads.logo}
          hint={t.uploads.logoHint}
          shape="square"
          fallback={brand.name.slice(0, 2).toUpperCase()}
        />
      </Card>
      <BrandForm key={brand.id} brand={brand} />
    </>
  );
}

import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { Palette, Plus } from "lucide-react";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { listBrands } from "@/lib/data/workspace";
import { fmt } from "@/i18n";
import { relativeTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.brands.metaTitle };
}

export default async function BrandsPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.brands.eyebrow}
        title={t.brands.title}
        description={t.brands.description}
        actions={
          <Button asChild>
            <Link href="/dashboard/brand/new">
              <Plus /> {t.brands.newBrand}
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<GridSkeleton count={3} />}>
        <BrandList />
      </Suspense>
    </>
  );
}

async function BrandList() {
  const [brands, { t, locale }] = await Promise.all([listBrands(), getT()]);
  if (brands.length === 0) {
    return (
      <EmptyState
        icon={Palette}
        title={t.brands.emptyTitle}
        description={t.brands.emptyBody}
        action={{ label: t.brands.emptyAction, href: "/dashboard/brand/new" }}
      />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {brands.map((b) => (
        <li key={b.id}>
          <Link
            href={`/dashboard/brand/${b.id}`}
            className="flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-raised"
          >
            <div className="flex h-2 overflow-hidden rounded-full bg-surface-raised" aria-hidden>
              {b.brand_colors.length > 0 ? (
                b.brand_colors.map((c, i) => <span key={`${c}-${i}`} className="flex-1" style={{ background: c }} />)
              ) : (
                <span className="flex-1 bg-gradient-to-r from-accent/50 to-secondary/40" />
              )}
            </div>
            <h2 className="mt-4 font-semibold">{b.name}</h2>
            <p className="mt-1 text-sm text-muted">{[b.industry, b.tone_of_voice].filter(Boolean).join(" · ") || t.brands.noDetails}</p>
            <p className="mt-auto pt-4 text-xs text-subtle">
              {(t.options.languages as Record<string, string>)[b.preferred_language] ?? b.preferred_language} ·{" "}
              {fmt(t.brands.updated, { when: relativeTime(b.updated_at, locale) })}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

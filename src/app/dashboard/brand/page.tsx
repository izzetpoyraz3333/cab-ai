import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Palette, Plus } from "lucide-react";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { listBrands } from "@/lib/data/workspace";
import { relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Brands" };

export default function BrandsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Brand Intelligence"
        title="Brands"
        description="Teach VYRA each brand's voice once. Choose a brand in any tool and results follow its guidelines."
        actions={
          <Button asChild>
            <Link href="/dashboard/brand/new">
              <Plus /> New brand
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
  const brands = await listBrands();
  if (brands.length === 0) {
    return (
      <EmptyState
        icon={Palette}
        title="No brand profiles yet"
        description="Add your tone of voice, audience, colours and phrases to avoid. It takes about three minutes."
        action={{ label: "Create a brand profile", href: "/dashboard/brand/new" }}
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
            <p className="mt-1 text-sm text-muted">{[b.industry, b.tone_of_voice].filter(Boolean).join(" · ") || "No details yet"}</p>
            <p className="mt-auto pt-4 text-xs text-subtle">
              {b.preferred_language} · Updated {relativeTime(b.updated_at)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

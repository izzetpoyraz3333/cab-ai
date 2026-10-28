import { Library, SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/feedback";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { listAssets } from "@/lib/data/workspace";
import { AssetGrid } from "./asset-grid";
import { Pagination } from "./pagination";

export async function AssetResults({
  searchParams,
  basePath,
  favorites = false,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  basePath: string;
  favorites?: boolean;
}) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? v : undefined]));
  const [result, { t }] = await Promise.all([listAssets({ ...params, favorites }), getT()]);
  const filtered = Boolean(params.q || params.type);

  if (result.items.length === 0) {
    if (filtered) return <EmptyState icon={SearchX} title={t.library.noMatches} description={t.library.noMatchesBody} />;
    return favorites ? (
      <EmptyState icon={Library} title={t.favorites.emptyTitle} description={t.favorites.emptyBody} action={{ label: t.favorites.emptyAction, href: "/dashboard/library" }} />
    ) : (
      <EmptyState icon={Library} title={t.library.emptyTitle} description={t.library.emptyBody} action={{ label: t.library.emptyAction, href: "/dashboard/create" }} />
    );
  }

  return (
    <>
      <p className="mb-3 text-xs text-subtle" aria-live="polite">
        {fmt(result.total === 1 ? t.common.item : t.common.items, { n: result.total })}
      </p>
      <AssetGrid assets={result.items} />
      <Pagination page={result.page} pageCount={result.pageCount} basePath={basePath} params={{ q: params.q, type: params.type, sort: params.sort }} />
    </>
  );
}

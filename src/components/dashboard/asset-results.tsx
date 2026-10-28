import { Library, SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/feedback";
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
  const result = await listAssets({ ...params, favorites });
  const filtered = Boolean(params.q || params.type);

  if (result.items.length === 0) {
    if (filtered) {
      return <EmptyState icon={SearchX} title="No matches" description="Try a different search term or clear the filters." />;
    }
    return favorites ? (
      <EmptyState
        icon={Library}
        title="No favorites yet"
        description="Star the results you love and they'll be collected here."
        action={{ label: "Open the library", href: "/dashboard/library" }}
      />
    ) : (
      <EmptyState
        icon={Library}
        title="Your library is empty"
        description="Generate a campaign or image prompt and it will be saved here automatically."
        action={{ label: "Create a campaign", href: "/dashboard/create" }}
      />
    );
  }

  return (
    <>
      <p className="mb-3 text-xs text-subtle" aria-live="polite">
        {result.total} {result.total === 1 ? "item" : "items"}
      </p>
      <AssetGrid assets={result.items} />
      <Pagination page={result.page} pageCount={result.pageCount} basePath={basePath} params={{ q: params.q, type: params.type, sort: params.sort }} />
    </>
  );
}

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";

/** Server-rendered pagination that preserves the current query string. */
export async function Pagination({
  page,
  pageCount,
  basePath,
  params = {},
}: {
  page: number;
  pageCount: number;
  basePath: string;
  params?: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return null;
  const { t } = await getT();
  const href = (p: number) => {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) search.set(k, v);
    if (p > 1) search.set("page", String(p));
    const qs = search.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const prev = (
    <>
      <ChevronLeft /> {t.common.previous}
    </>
  );
  const next = (
    <>
      {t.common.next} <ChevronRight />
    </>
  );
  return (
    <nav aria-label={fmt(t.common.pageOf, { page, total: pageCount })} className="mt-8 flex items-center justify-between gap-4">
      <p className="text-sm text-muted">{fmt(t.common.pageOf, { page, total: pageCount })}</p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={href(page - 1)} rel="prev">
              {prev}
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="sm" disabled>
            {prev}
          </Button>
        )}
        {page < pageCount ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={href(page + 1)} rel="next">
              {next}
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="sm" disabled>
            {next}
          </Button>
        )}
      </div>
    </nav>
  );
}

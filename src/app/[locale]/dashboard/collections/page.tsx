import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bookmark, Globe2, Lock } from "lucide-react";
import { CollectionEditor } from "@/components/community/collections";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { fmt } from "@/i18n";
import { relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { listMyCollections } from "@/lib/data/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.collections.title };
}

export default async function CollectionsPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t.collections.title} description={t.collections.description} actions={<CollectionEditor />} />
      <Suspense fallback={<GridSkeleton />}>
        <CollectionList />
      </Suspense>
    </>
  );
}

async function CollectionList() {
  const [collections, { t, locale }] = await Promise.all([listMyCollections(), getT()]);
  const k = t.collections;
  if (collections.length === 0) return <EmptyState icon={Bookmark} title={k.noneYet} description={k.emptyBody} action={{ label: t.community.title, href: "/community" }} />;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {collections.map((c) => (
        <li key={c.id} className="relative rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong">
          <p className="flex items-center gap-1.5 text-xs text-subtle">
            {c.is_public ? <Globe2 className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
            {c.is_public ? k.public : k.private}
          </p>
          <h2 className="mt-2 font-semibold">
            <Link href={`/community/collections/${c.id}`} className="after:absolute after:inset-0 after:rounded-xl">
              {c.title}
            </Link>
          </h2>
          {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>}
          <p className="mt-3 text-xs text-subtle">
            {fmt(k.items, { n: c.item_count })} · {relativeTime(c.updated_at, locale)}
          </p>
        </li>
      ))}
    </ul>
  );
}

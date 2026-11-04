import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Globe2, Lock } from "lucide-react";
import { AuthorChip, PostCard, PromptCard } from "@/components/community/cards";
import { CollectionEditor, DeleteCollectionButton } from "@/components/community/collections";
import { Badge, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getCollection } from "@/lib/data/community";

export async function generateMetadata(props: PageProps<"/[locale]/community/collections/[id]">): Promise<Metadata> {
  const [{ id }, { t }] = await Promise.all([props.params, getT()]);
  const data = await getCollection(id);
  return { title: data?.collection.title ?? t.collections.title, robots: data?.collection.is_public ? undefined : { index: false } };
}

export default function CollectionPage(props: PageProps<"/[locale]/community/collections/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <CollectionBody params={props.params} />
      </Suspense>
    </div>
  );
}

async function CollectionBody({ params }: Pick<PageProps<"/[locale]/community/collections/[id]">, "params">) {
  const { id } = await params;
  const [data, { t }] = await Promise.all([getCollection(id), getT()]);
  if (!data) notFound();
  const { collection, owner, isOwner, prompts, posts } = data;
  const k = t.collections;
  const empty = prompts.length === 0 && posts.length === 0;

  return (
    <>
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Badge tone={collection.is_public ? "info" : "neutral"}>
            {collection.is_public ? <Globe2 className="size-3" aria-hidden /> : <Lock className="size-3" aria-hidden />}{" "}
            {collection.is_public ? k.public : k.private}
          </Badge>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{collection.title}</h1>
          {collection.description && <p className="mt-2 max-w-2xl text-muted">{collection.description}</p>}
          <div className="mt-3 flex items-center gap-3 text-xs text-subtle">
            <AuthorChip author={owner} />
            <span>{fmt(k.items, { n: collection.item_count })}</span>
          </div>
        </div>
        {isOwner && (
          <div className="flex shrink-0 gap-2">
            <CollectionEditor collection={collection} />
            <DeleteCollectionButton id={collection.id} />
          </div>
        )}
      </header>
      {empty && <p className="text-sm text-muted">{k.emptyCollection}</p>}
      {posts.length > 0 && (
        <section aria-labelledby="collection-posts" className="mb-10">
          <h2 id="collection-posts" className="mb-4 text-[15px] font-semibold">
            {t.community.showcase}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </ul>
        </section>
      )}
      {prompts.length > 0 && (
        <section aria-labelledby="collection-prompts">
          <h2 id="collection-prompts" className="mb-4 text-[15px] font-semibold">
            {t.community.prompts}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {prompts.map((p) => (
              <PromptCard key={p.id} prompt={p} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

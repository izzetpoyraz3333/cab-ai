import type { Metadata } from "next";
import { CommunityNav } from "@/components/community/community-nav";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { PromptCard, QueryTabs } from "@/components/community/cards";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { Pagination } from "@/components/dashboard/pagination";
import { PageIntro } from "@/components/marketing/page-intro";
import { EmptyState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/surfaces";
import { promptCategories } from "@/config/options";
import { getT } from "@/i18n/server";
import { listCommunityPrompts, parsePromptSort } from "@/lib/data/community";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.community.promptsTitle, description: t.community.promptsDescription };
}

export default async function CommunityPromptsPage(props: PageProps<"/[locale]/community/prompts">) {
  const { t } = await getT();
  const c = t.community;
  const p = t.prompts;
  return (
    <>
      <PageIntro eyebrow={c.eyebrow} title={c.promptsTitle} description={c.promptsDescription} />
      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <CommunityNav current="prompts" />
        <Suspense fallback={null}>
          <FilterBar
            placeholder={c.searchPrompts}
            selects={[
              {
                name: "category",
                label: p.category,
                options: [{ value: "", label: p.allCategories }, ...promptCategories.map((x) => ({ value: x.value, label: t.options.promptCategories[x.value] }))],
              },
              {
                name: "language",
                label: p.languageFilter,
                options: [
                  { value: "", label: p.allLanguages },
                  { value: "English", label: t.options.languages.English },
                  { value: "Turkish", label: t.options.languages.Turkish },
                ],
              },
            ]}
          />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <PromptGrid searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function PromptGrid({ searchParams }: Pick<PageProps<"/[locale]/community/prompts">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const sort = parsePromptSort(str("sort"));
  const category = promptCategories.some((x) => x.value === str("category")) ? str("category") : undefined;
  const language = str("language") === "English" || str("language") === "Turkish" ? str("language") : undefined;
  const [prompts, { t }] = await Promise.all([listCommunityPrompts({ sort, category, language, q: str("q"), page: str("page") }), getT()]);
  const c = t.community;
  const query = { sort, category, language, q: str("q") };

  return (
    <>
      <div className="mb-5">
        <QueryTabs
          label={c.sort}
          param="sort"
          basePath="/community/prompts"
          current={sort}
          query={query}
          options={(["top", "trending", "new"] as const).map((v) => ({ value: v, label: c.sorts[v] }))}
        />
      </div>
      {prompts.items.length === 0 ? (
        <EmptyState icon={SearchX} title={c.emptyPrompts} description={c.emptyPromptsBody} />
      ) : (
        <>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {prompts.items.map((x) => (
              <PromptCard key={x.id} prompt={x} />
            ))}
          </ul>
          <div className="mt-8">
            <Pagination page={prompts.page} pageCount={prompts.pageCount} basePath="/community/prompts" params={query} />
          </div>
        </>
      )}
    </>
  );
}

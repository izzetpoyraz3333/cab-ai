import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Suspense } from "react";
import { ScrollText, SearchX } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { TemplateDeleteButton, TemplateEditor } from "@/components/prompts/template-editor";
import { TemplateRunner } from "@/components/prompts/template-runner";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { promptCategories } from "@/config/options";
import { fmt } from "@/i18n";
import { requireUser } from "@/lib/auth/session";
import { listPromptTemplates } from "@/lib/data/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.prompts.metaTitle };
}


export default async function PromptsPage(props: PageProps<"/[locale]/dashboard/prompts">) {
  const { t } = await getT();
  const p = t.prompts;
  const categoryOptions = [{ value: "", label: p.allCategories }, ...promptCategories.map((c) => ({ value: c.value, label: t.options.promptCategories[c.value] }))];
  const ownerOptions = [
    { value: "", label: p.allTemplates },
    { value: "mine", label: p.myTemplates },
  ];
  const languageOptions = [
    { value: "", label: p.allLanguages },
    { value: "English", label: t.options.languages.English },
    { value: "Turkish", label: t.options.languages.Turkish },
  ];
  return (
    <>
      <PageHeader
        eyebrow={p.eyebrow}
        title={p.title}
        description={p.description}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="secondary">
              <Link href="/community/prompts">{p.browseCommunity}</Link>
            </Button>
            <TemplateEditor />
          </div>
        }
      />
      <Suspense fallback={null}>
        <FilterBar
          placeholder={p.search}
          selects={[
            { name: "category", label: p.category, options: categoryOptions },
            { name: "language", label: p.languageFilter, options: languageOptions },
            { name: "owner", label: p.owner, options: ownerOptions },
          ]}
        />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <TemplateGrid searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function TemplateGrid({ searchParams }: Pick<PageProps<"/[locale]/dashboard/prompts">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const category = promptCategories.some((c) => c.value === str("category")) ? str("category") : undefined;
  const language = str("language") === "English" || str("language") === "Turkish" ? str("language") : undefined;
  const [user, templates, { t }] = await Promise.all([
    requireUser(),
    listPromptTemplates({ q: str("q"), category, language, mine: str("owner") === "mine" }),
    getT(),
  ]);
  const p = t.prompts;

  if (templates.length === 0) {
    return str("owner") === "mine" ? (
      <EmptyState icon={ScrollText} title={p.noPrivate} description={p.noPrivateBody} />
    ) : (
      <EmptyState icon={SearchX} title={p.noMatch} description={p.noMatchBody} />
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {templates.map((tpl) => {
        const mine = tpl.user_id === user.id;
        return (
          <li key={tpl.id} className="flex flex-col rounded-xl border border-border bg-surface p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="neutral">{(t.options.promptCategories as Record<string, string>)[tpl.category] ?? tpl.category}</Badge>
                {mine ? (
                  tpl.visibility === "public" ? (
                    <Badge tone="success">{p.public}</Badge>
                  ) : (
                    <Badge tone="accent">{p.private}</Badge>
                  )
                ) : (
                  <Badge tone="info">{p.curated}</Badge>
                )}
              </div>
              {mine && (
                <div className="-mt-1 -mr-1 flex">
                  <TemplateEditor template={tpl} />
                  <TemplateDeleteButton id={tpl.id} title={tpl.title} />
                </div>
              )}
            </div>
            <h2 className="mt-3 font-semibold">{tpl.title}</h2>
            {tpl.description && <p className="mt-1 text-sm text-muted">{tpl.description}</p>}
            <p className="mt-3 line-clamp-3 flex-1 rounded-lg bg-bg-subtle p-3 font-mono text-xs leading-relaxed text-muted">{tpl.template}</p>
            <div className="mt-4 flex items-center justify-between gap-2">
              <p className="truncate text-xs text-subtle">
                {fmt(tpl.variables.length === 1 ? p.variable : p.variables, { n: tpl.variables.length })} ·{" "}
                {(t.options.languages as Record<string, string>)[tpl.language] ?? tpl.language}
                {tpl.visibility !== "private" && <> · {fmt(p.likes, { n: tpl.like_count })}</>}
              </p>
              <TemplateRunner template={tpl} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

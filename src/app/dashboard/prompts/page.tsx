import type { Metadata } from "next";
import { Suspense } from "react";
import { ScrollText, SearchX } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { GridSkeleton } from "@/components/dashboard/page-skeleton";
import { TemplateDeleteButton, TemplateEditor } from "@/components/prompts/template-editor";
import { TemplateRunner } from "@/components/prompts/template-runner";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { labelFor, promptCategories } from "@/config/options";
import { requireUser } from "@/lib/auth/session";
import { listPromptTemplates } from "@/lib/data/workspace";

export const metadata: Metadata = { title: "Prompt Library" };

const categoryOptions = [{ value: "", label: "All categories" }, ...promptCategories];
const ownerOptions = [
  { value: "", label: "All templates" },
  { value: "mine", label: "My templates" },
];

export default function PromptsPage(props: PageProps<"/dashboard/prompts">) {
  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="Prompt Library"
        description="Curated starting points and your own reusable prompts. Fill in the variables and preview before you use one."
        actions={<TemplateEditor />}
      />
      <Suspense fallback={null}>
        <FilterBar
          placeholder="Search templates"
          selects={[
            { name: "category", label: "Category", options: categoryOptions },
            { name: "owner", label: "Owner", options: ownerOptions },
          ]}
        />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <TemplateGrid searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function TemplateGrid({ searchParams }: Pick<PageProps<"/dashboard/prompts">, "searchParams">) {
  const raw = await searchParams;
  const str = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const category = promptCategories.some((c) => c.value === str("category")) ? str("category") : undefined;
  const [user, templates] = await Promise.all([
    requireUser(),
    listPromptTemplates({ q: str("q"), category, mine: str("owner") === "mine" }),
  ]);

  if (templates.length === 0) {
    return str("owner") === "mine" ? (
      <EmptyState icon={ScrollText} title="No private templates yet" description="Save prompts you reuse often with “New template”." />
    ) : (
      <EmptyState icon={SearchX} title="No templates match" description="Try another search or category." />
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {templates.map((t) => {
        const mine = t.user_id === user.id;
        return (
          <li key={t.id} className="flex flex-col rounded-xl border border-border bg-surface p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="neutral">{labelFor(promptCategories, t.category)}</Badge>
                {mine ? <Badge tone="accent">Private</Badge> : <Badge tone="info">Curated</Badge>}
              </div>
              {mine && (
                <div className="-mt-1 -mr-1 flex">
                  <TemplateEditor template={t} />
                  <TemplateDeleteButton id={t.id} title={t.title} />
                </div>
              )}
            </div>
            <h2 className="mt-3 font-semibold">{t.title}</h2>
            {t.description && <p className="mt-1 text-sm text-muted">{t.description}</p>}
            <p className="mt-3 line-clamp-3 flex-1 rounded-lg bg-bg-subtle p-3 font-mono text-xs leading-relaxed text-muted">{t.template}</p>
            <div className="mt-4 flex items-center justify-between gap-2">
              <p className="truncate text-xs text-subtle">
                {t.variables.length} variable{t.variables.length === 1 ? "" : "s"} · {t.language}
              </p>
              <TemplateRunner template={t} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

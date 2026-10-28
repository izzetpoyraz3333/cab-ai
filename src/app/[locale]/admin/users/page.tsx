import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { listUsersAdmin } from "@/lib/data/admin";
import { formatDate, formatNumber } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.usersMeta };
}

export default async function AdminUsersPage(props: PageProps<"/[locale]/admin/users">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader eyebrow={t.admin.eyebrow} title={t.admin.usersTitle} description={t.admin.usersBody} />
      <Suspense fallback={null}>
        <FilterBar placeholder={t.admin.usersSearch} />
      </Suspense>
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <UserTable searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function UserTable({ searchParams }: Pick<PageProps<"/[locale]/admin/users">, "searchParams">) {
  const { q, page } = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const [result, { t, locale }] = await Promise.all([listUsersAdmin({ q: str(q), page: str(page) }), getT()]);
  const a = t.admin;
  if (result.items.length === 0) return <EmptyState icon={Users} title={a.noUsers} description={a.noUsersBody} />;
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">{a.usersCaption}</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{a.user}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.plan}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.creditsMonth}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.status}</th>
              <th scope="col" className="px-4 py-3 font-medium">{a.joined}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {result.items.map((u) => (
              <tr key={u.id} className="hover:bg-surface-hover">
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-accent-text">
                    {u.display_name ?? "—"}
                  </Link>
                  <p className="text-xs text-subtle">{u.email}</p>
                </td>
                <td className="px-4 py-3">{(t.plans as Record<string, { name: string }>)[u.plan_id]?.name ?? u.plan_id}</td>
                <td className="px-4 py-3 tabular-nums">{formatNumber(u.creditsUsed, locale)}</td>
                <td className="px-4 py-3">{u.is_suspended ? <Badge tone="danger">{a.suspended}</Badge> : <Badge tone="success">{a.active}</Badge>}</td>
                <td className="px-4 py-3 text-muted">{formatDate(u.created_at, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/admin/users" params={{ q: str(q) }} />
    </>
  );
}

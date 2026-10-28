import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { listUsersAdmin } from "@/lib/data/admin";
import { formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Users · Admin" };

export default function AdminUsersPage(props: PageProps<"/admin/users">) {
  return (
    <>
      <PageHeader eyebrow="Administration" title="Users" description="Search accounts, review plans and usage, and suspend abuse." />
      <Suspense fallback={null}>
        <FilterBar placeholder="Search by email or name" />
      </Suspense>
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <UserTable searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function UserTable({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  const { q, page } = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const result = await listUsersAdmin({ q: str(q), page: str(page) });
  if (result.items.length === 0) return <EmptyState icon={Users} title="No users found" description="Try a different search." />;
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">User accounts</caption>
          <thead className="bg-surface text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">User</th>
              <th scope="col" className="px-4 py-3 font-medium">Plan</th>
              <th scope="col" className="px-4 py-3 font-medium">Credits this month</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Joined</th>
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
                <td className="px-4 py-3 capitalize">{u.plan_id}</td>
                <td className="px-4 py-3 tabular-nums">{formatNumber(u.creditsUsed)}</td>
                <td className="px-4 py-3">{u.is_suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}</td>
                <td className="px-4 py-3 text-muted">{formatDate(u.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} pageCount={result.pageCount} basePath="/admin/users" params={{ q: str(q) }} />
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { PageHeader } from "@/components/ui/feedback";
import { Card, Skeleton } from "@/components/ui/surfaces";
import { isTextAIConfigured } from "@/lib/ai/provider";
import { requireAdmin } from "@/lib/auth/session";
import { getAuditLog, listContactMessages } from "@/lib/data/admin";
import { isSupabaseConfigured, publicEnv } from "@/lib/env/public";
import { isServiceRoleConfigured } from "@/lib/supabase/admin";
import { formatDateTime, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "System · Admin" };

export default function AdminSystemPage(props: PageProps<"/admin/system">) {
  return (
    <>
      <PageHeader eyebrow="Administration" title="System & audit" description="Configuration status, administrative audit trail and inbound messages." />
      <Suspense fallback={<Skeleton className="mb-6 h-40 rounded-xl" />}>
        <ConfigStatus />
      </Suspense>
      <Suspense fallback={<ListSkeleton />}>
        <AuditBody searchParams={props.searchParams} />
      </Suspense>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <ContactBody />
      </Suspense>
    </>
  );
}

async function ConfigStatus() {
  await requireAdmin();
  // Booleans only — secret values are never read into the page.
  const checks = [
    { label: "Supabase URL & publishable key", ok: isSupabaseConfigured() },
    { label: "Service role key (server)", ok: isServiceRoleConfigured() },
    { label: "Gemini API key (server)", ok: isTextAIConfigured() },
    { label: `Site URL (${publicEnv.siteUrl})`, ok: !publicEnv.siteUrl.includes("localhost") || process.env.NODE_ENV !== "production" },
  ];
  return (
    <Card className="mb-6 p-5">
      <h2 className="text-[15px] font-semibold">Configuration</h2>
      <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-2">
            {c.ok ? <CheckCircle2 className="size-4 text-success" aria-label="OK" /> : <XCircle className="size-4 text-danger" aria-label="Missing" />}
            {c.label}
          </li>
        ))}
      </ul>
    </Card>
  );
}

async function AuditBody({ searchParams }: Pick<PageProps<"/admin/system">, "searchParams">) {
  const { page } = await searchParams;
  const log = await getAuditLog({ page: typeof page === "string" ? page : undefined });
  return (
    <Card className="mb-6">
      <h2 className="p-5 pb-3 text-[15px] font-semibold">Audit log</h2>
      {log.items.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">No administrative actions recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-subtle">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">When</th>
                <th scope="col" className="px-5 py-2 font-medium">Actor</th>
                <th scope="col" className="px-5 py-2 font-medium">Action</th>
                <th scope="col" className="px-5 py-2 font-medium">Target</th>
                <th scope="col" className="px-5 py-2 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {log.items.map((e) => (
                <tr key={e.id}>
                  <td className="px-5 py-2.5 whitespace-nowrap text-muted">{formatDateTime(e.created_at)}</td>
                  <td className="px-5 py-2.5">{e.actorEmail ?? "—"}</td>
                  <td className="px-5 py-2.5 font-mono text-xs">{e.action}</td>
                  <td className="px-5 py-2.5 font-mono text-xs text-muted">
                    {e.target_type}:{e.target_id?.slice(0, 8)}
                  </td>
                  <td className="max-w-xs truncate px-5 py-2.5 font-mono text-xs text-subtle">{JSON.stringify(e.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="px-5 pb-4">
        <Pagination page={log.page} pageCount={log.pageCount} basePath="/admin/system" />
      </div>
    </Card>
  );
}

async function ContactBody() {
  const messages = await listContactMessages();
  return (
    <Card>
      <h2 className="p-5 pb-3 text-[15px] font-semibold">Contact messages</h2>
      {messages.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">No messages yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {messages.map((m) => (
            <li key={m.id} className="px-5 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {m.name} <span className="font-normal text-subtle">· {m.email} · {m.topic}</span>
                </p>
                <span className="text-xs text-subtle">{formatDateTime(m.created_at)}</span>
              </div>
              <p className="mt-1 text-muted">{truncate(m.message, 280)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

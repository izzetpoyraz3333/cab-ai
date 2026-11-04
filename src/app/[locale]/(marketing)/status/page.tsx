import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { PageIntro } from "@/components/marketing/page-intro";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatDateTime, formatNumber } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { getPublicStatus } from "@/lib/data/status";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.systemStatus.meta, description: t.systemStatus.body };
}

export default async function StatusPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro eyebrow={t.systemStatus.eyebrow} title={t.systemStatus.title} description={t.systemStatus.body} />
      <div className="mx-auto max-w-4xl px-4 pb-24 sm:px-6">
        <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
          <StatusBody />
        </Suspense>
      </div>
    </>
  );
}

type State = "up" | "down" | "off";

function Row({ label, state, detail, stateLabel }: { label: string; state: State; detail?: string; stateLabel: string }) {
  const Icon = state === "up" ? CheckCircle2 : state === "down" ? XCircle : CircleSlash;
  return (
    <li className="flex items-center gap-3 px-5 py-4">
      <Icon className={cn("size-5 shrink-0", state === "up" ? "text-success" : state === "down" ? "text-danger" : "text-subtle")} aria-hidden />
      <span className="flex-1 font-medium">{label}</span>
      {detail && <span className="font-mono text-xs text-subtle">{detail}</span>}
      <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", state === "up" ? "bg-success-soft text-success" : state === "down" ? "bg-danger-soft text-danger" : "bg-surface-raised text-muted")}>
        {stateLabel}
      </span>
    </li>
  );
}

async function StatusBody() {
  const [s, { t, locale }] = await Promise.all([getPublicStatus(), getT()]);
  const k = t.systemStatus;
  const allUp = s.database.up;
  const label = (state: State) => k.states[state];
  const hours = Math.floor(s.uptimeSeconds / 3600);
  const minutes = Math.floor((s.uptimeSeconds % 3600) / 60);
  const successRate = s.stats && s.stats.jobs24h > 0 ? Math.round((s.stats.succeeded24h / s.stats.jobs24h) * 100) : null;

  return (
    <div className="space-y-8">
      <div
        role="status"
        className={cn(
          "flex items-center gap-3 rounded-2xl border p-5",
          allUp ? "border-success/40 bg-success-soft/40" : "border-danger/40 bg-danger-soft/40",
        )}
      >
        <span className={cn("relative flex size-3")} aria-hidden>
          <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-60", allUp ? "bg-success" : "bg-danger")} />
          <span className={cn("relative inline-flex size-3 rounded-full", allUp ? "bg-success" : "bg-danger")} />
        </span>
        <p className="font-semibold">{allUp ? k.allUp : k.degraded}</p>
        <p className="ml-auto text-xs text-subtle">{fmt(k.checkedAt, { time: formatDateTime(s.checkedAt, locale) })}</p>
      </div>

      <section aria-labelledby="components">
        <h2 id="components" className="mb-3 text-sm font-medium tracking-wide text-subtle uppercase">
          {k.components}
        </h2>
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          <Row label={k.web} state="up" detail={fmt(k.uptime, { h: hours, m: minutes })} stateLabel={label("up")} />
          <Row
            label={k.database}
            state={s.database.up ? "up" : "down"}
            detail={s.database.latencyMs !== null ? `${s.database.latencyMs} ms` : undefined}
            stateLabel={label(s.database.up ? "up" : "down")}
          />
          <Row label={k.ai} state={s.ai ? "up" : "off"} stateLabel={s.ai ? label("up") : k.notConfigured} />
          <Row label={k.email} state={s.email ? "up" : "off"} stateLabel={s.email ? label("up") : k.consoleOnly} />
          <Row label={k.captcha} state={s.captcha ? "up" : "off"} stateLabel={s.captcha ? label("up") : k.notConfigured} />
        </ul>
      </section>

      {s.stats && (
        <section aria-labelledby="activity">
          <h2 id="activity" className="mb-3 text-sm font-medium tracking-wide text-subtle uppercase">
            {k.activity}
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [k.generations24h, formatNumber(s.stats.jobs24h, locale)],
              [k.successRate, successRate === null ? "—" : `${successRate}%`],
              [k.medianTime, s.stats.p50Ms24h ? `${(s.stats.p50Ms24h / 1000).toFixed(1)} s` : "—"],
              [k.posts7d, formatNumber(s.stats.posts7d, locale)],
            ].map(([name, value]) => (
              <div key={name} className="rounded-2xl border border-border bg-surface p-5">
                <dt className="text-xs text-subtle">{name}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-subtle">{k.privacyNote}</p>
        </section>
      )}

      <p className="text-sm text-muted">
        {k.monitor} <code className="rounded bg-bg-subtle px-1.5 py-0.5 font-mono text-xs">GET /api/health</code>
      </p>
    </div>
  );
}

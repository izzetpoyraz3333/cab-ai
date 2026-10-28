import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { Stat } from "@/components/admin/stat";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { describeTextProvider } from "@/lib/ai/provider";
import { requireAdmin } from "@/lib/auth/session";
import { getProviderHealth } from "@/lib/data/admin";
import { fmt } from "@/i18n";
import { formatDateTime } from "@/i18n/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.providersMeta };
}

export default async function AdminProvidersPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.admin.eyebrow}
        title={t.admin.providersTitle}
        description={t.admin.providersBody}
      />
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <ProvidersBody />
      </Suspense>
    </>
  );
}

async function ProvidersBody() {
  await requireAdmin();
  const [text, health, { t, locale }] = await Promise.all([Promise.resolve(describeTextProvider()), getProviderHealth(), getT()]);
  const a = t.admin;
  const failureRate = health.total ? health.providerFailures / health.total : 0;
  const status = !text.configured ? "not_configured" : health.total === 0 ? "idle" : failureRate > 0.2 ? "degraded" : "healthy";

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">{a.textProvider}</h2>
            <p className="mt-1 text-sm text-muted">{a.textProviderBody}</p>
          </div>
          {status === "healthy" && (
            <Badge tone="success">
              <CheckCircle2 /> {a.healthy}
            </Badge>
          )}
          {status === "idle" && <Badge tone="neutral">{a.idle}</Badge>}
          {status === "degraded" && (
            <Badge tone="warning">
              <XCircle /> {a.degraded}
            </Badge>
          )}
          {status === "not_configured" && (
            <Badge tone="danger">
              <CircleSlash /> {a.notConfigured}
            </Badge>
          )}
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-subtle">{a.apiKey}</dt>
            <dd className="mt-1">{text.configured ? a.keySet : a.keyMissing}</dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">{a.configuredModel}</dt>
            <dd className="mt-1 font-mono text-xs">{text.model}</dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">{a.timeout}</dt>
            <dd className="mt-1">{Math.round(text.timeoutMs / 1000)}s</dd>
          </div>
        </dl>
        {health.models.length > 0 && (
          <p className="mt-4 text-xs text-subtle">{fmt(a.modelsSeen, { list: health.models.join(", ") })}</p>
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={a.requests24} value={health.total} />
        <Stat label={a.providerErrors24} value={health.providerFailures} hint={health.total ? fmt(a.ofRequests, { pct: (failureRate * 100).toFixed(1) }) : undefined} />
        <Stat label={a.medianDuration} value={health.medianMs ? `${(health.medianMs / 1000).toFixed(1)}s` : "—"} hint={a.successfulRequests} />
        <Stat label={a.lastRequest} value={health.lastJobAt ? formatDateTime(health.lastJobAt, locale) : "—"} />
      </div>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">{a.imageProvider}</h2>
            <p className="mt-1 text-sm text-muted">{a.imageProviderBody}</p>
          </div>
          <Badge tone="neutral">{a.notConnected}</Badge>
        </div>
      </Card>
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { Stat } from "@/components/admin/stat";
import { PageHeader } from "@/components/ui/feedback";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { describeTextProvider } from "@/lib/ai/provider";
import { requireAdmin } from "@/lib/auth/session";
import { getProviderHealth } from "@/lib/data/admin";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "AI providers · Admin" };

export default function AdminProvidersPage() {
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="AI providers"
        description="Provider configuration and health. API keys are set through server environment variables and are never displayed."
      />
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <ProvidersBody />
      </Suspense>
    </>
  );
}

async function ProvidersBody() {
  await requireAdmin();
  const [text, health] = await Promise.all([Promise.resolve(describeTextProvider()), getProviderHealth()]);
  const failureRate = health.total ? health.providerFailures / health.total : 0;
  const status = !text.configured ? "not_configured" : health.total === 0 ? "idle" : failureRate > 0.2 ? "degraded" : "healthy";

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Text generation · Google Gemini</h2>
            <p className="mt-1 text-sm text-muted">Used by Campaign Studio, Visual Lab and the Assistant.</p>
          </div>
          {status === "healthy" && (
            <Badge tone="success">
              <CheckCircle2 /> Healthy
            </Badge>
          )}
          {status === "idle" && <Badge tone="neutral">No traffic in 24h</Badge>}
          {status === "degraded" && (
            <Badge tone="warning">
              <XCircle /> Elevated provider errors
            </Badge>
          )}
          {status === "not_configured" && (
            <Badge tone="danger">
              <CircleSlash /> Not configured
            </Badge>
          )}
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-subtle">API key</dt>
            <dd className="mt-1">{text.configured ? "Set (GEMINI_API_KEY)" : "Missing — set GEMINI_API_KEY"}</dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">Configured model</dt>
            <dd className="mt-1 font-mono text-xs">{text.model}</dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">Request timeout</dt>
            <dd className="mt-1">{Math.round(text.timeoutMs / 1000)}s</dd>
          </div>
        </dl>
        {health.models.length > 0 && (
          <p className="mt-4 text-xs text-subtle">Models seen in the last 24h: {health.models.join(", ")}</p>
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Requests (24h)" value={health.total} />
        <Stat label="Provider errors (24h)" value={health.providerFailures} hint={health.total ? `${(failureRate * 100).toFixed(1)}% of requests` : undefined} />
        <Stat label="Median duration" value={health.medianMs ? `${(health.medianMs / 1000).toFixed(1)}s` : "—"} hint="Successful requests" />
        <Stat label="Last request" value={health.lastJobAt ? formatDateTime(health.lastJobAt) : "—"} />
      </div>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Image generation</h2>
            <p className="mt-1 text-sm text-muted">
              No image provider is connected. The Visual Lab runs in prompt-builder mode and tells users so. Connecting
              one requires choosing a provider, adding a server-side adapter and storage for generated files.
            </p>
          </div>
          <Badge tone="neutral">Not connected</Badge>
        </div>
      </Card>
    </div>
  );
}

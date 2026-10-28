import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { FeatureRow, PlanRow } from "@/components/admin/plan-editors";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Card, Skeleton } from "@/components/ui/surfaces";
import { getPlansAndFeatures } from "@/lib/data/admin";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.admin.plansMeta };
}

export default async function AdminPlansPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        eyebrow={t.admin.eyebrow}
        title={t.admin.plansTitle}
        description={t.admin.plansBody}
      />
      <Alert tone="info" className="mb-6">
        <Info />
        <p>
          {t.admin.plansNotice.split("{file}")[0]}
          <code className="font-mono text-xs">src/config/plans.ts</code>
          {t.admin.plansNotice.split("{file}")[1]}
        </p>
      </Alert>
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <PlansBody />
      </Suspense>
    </>
  );
}

async function PlansBody() {
  const [{ plans, features }, { t }] = await Promise.all([getPlansAndFeatures(), getT()]);
  const a = t.admin;
  return (
    <div className="space-y-6">
      <Card className="overflow-x-auto">
        <h2 className="p-5 pb-2 text-[15px] font-semibold">{a.entitlements}</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{a.plan}</th>
              <th scope="col" className="px-3 py-2 font-medium">{a.monthlyCredits}</th>
              <th scope="col" className="px-3 py-2 font-medium">{a.brands}</th>
              <th scope="col" className="px-3 py-2 font-medium">{a.projects}</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">{t.common.save}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {plans.map((p) => (
              <PlanRow key={`${p.id}-${p.updated_at}`} plan={{ ...p, name: (t.plans as Record<string, { name: string }>)[p.id]?.name ?? p.name }} />
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="overflow-x-auto">
        <h2 className="p-5 pb-2 text-[15px] font-semibold">{a.featureCosts}</h2>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{a.feature}</th>
              <th scope="col" className="px-3 py-2 font-medium">{a.creditsPerRun}</th>
              <th scope="col" className="px-3 py-2 font-medium">{a.availability}</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">{t.common.save}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {features.map((f) => (
              <FeatureRow key={`${f.id}-${f.updated_at}`} feature={{ ...f, name: (t.features as Record<string, string>)[f.id] ?? f.name }} />
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

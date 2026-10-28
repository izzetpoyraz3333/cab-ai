import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { FeatureRow, PlanRow } from "@/components/admin/plan-editors";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Card, Skeleton } from "@/components/ui/surfaces";
import { getPlansAndFeatures } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Plans · Admin" };

export default function AdminPlansPage() {
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Plans & costs"
        description="Enforced quotas and per-feature credit costs. Changes apply immediately and are audited."
      />
      <Alert tone="info" className="mb-6">
        <Info />
        <p>
          These values are what the database enforces. The public pricing page reads <code className="font-mono text-xs">src/config/plans.ts</code> —
          update it too when you change the offer.
        </p>
      </Alert>
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <PlansBody />
      </Suspense>
    </>
  );
}

async function PlansBody() {
  const { plans, features } = await getPlansAndFeatures();
  return (
    <div className="space-y-6">
      <Card className="overflow-x-auto">
        <h2 className="p-5 pb-2 text-[15px] font-semibold">Plan entitlements</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Plan</th>
              <th scope="col" className="px-3 py-2 font-medium">Monthly credits</th>
              <th scope="col" className="px-3 py-2 font-medium">Brands</th>
              <th scope="col" className="px-3 py-2 font-medium">Projects</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Save</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {plans.map((p) => (
              <PlanRow key={`${p.id}-${p.updated_at}`} plan={p} />
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="overflow-x-auto">
        <h2 className="p-5 pb-2 text-[15px] font-semibold">AI feature costs</h2>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-subtle">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Feature</th>
              <th scope="col" className="px-3 py-2 font-medium">Credits per run</th>
              <th scope="col" className="px-3 py-2 font-medium">Availability</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Save</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {features.map((f) => (
              <FeatureRow key={`${f.id}-${f.updated_at}`} feature={f} />
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

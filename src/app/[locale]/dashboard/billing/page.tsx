import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { PlanCard } from "@/components/marketing/sections";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { billingEnabled, plans } from "@/config/plans";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.billing.metaTitle };
}

export default async function BillingPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t.billing.title} description={t.billing.description} />
      {!billingEnabled && (
        <Alert tone="info" className="mb-8">
          <Info />
          <div>
            <p className="font-medium">{t.billing.noticeTitle}</p>
            <p className="mt-0.5 text-muted">{t.billing.noticeBody}</p>
          </div>
        </Alert>
      )}
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <PlanGrid />
      </Suspense>
    </>
  );
}

async function PlanGrid() {
  const user = await requireUser();
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} cta={plan.id !== user.planId} current={plan.id === user.planId} />
      ))}
    </div>
  );
}

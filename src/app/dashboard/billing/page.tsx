import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { PlanCard } from "@/components/marketing/sections";
import { PageHeader } from "@/components/ui/feedback";
import { Alert, Badge, Skeleton } from "@/components/ui/surfaces";
import { billingEnabled, plans } from "@/config/plans";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Billing" };

export default function BillingPage() {
  return (
    <>
      <PageHeader title="Billing" description="Your plan and what's coming next." />
      {!billingEnabled && (
        <Alert tone="info" className="mb-8">
          <Info />
          <div>
            <p className="font-medium">Payments aren&apos;t enabled yet</p>
            <p className="mt-0.5 text-muted">
              No payment provider is connected, so upgrades can&apos;t be purchased and no card details are collected.
              Join the waitlist from a plan below to be notified when Pro and Team open.
            </p>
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
        <div key={plan.id} className="relative flex flex-col">
          {plan.id === user.planId && (
            <Badge tone="success" className="absolute -top-2.5 left-5 z-10">
              Current plan
            </Badge>
          )}
          <PlanCard plan={plan} cta={plan.id !== user.planId} />
        </div>
      ))}
    </div>
  );
}

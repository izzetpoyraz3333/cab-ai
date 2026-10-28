import type { Metadata } from "next";
import { Info } from "lucide-react";
import { PageIntro } from "@/components/marketing/page-intro";
import { Faq, PlanComparison, PricingGrid } from "@/components/marketing/sections";
import { Alert } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.marketing.pricing.metaTitle, description: t.marketing.pricing.metaDescription };
}

export default async function PricingPage() {
  const { t } = await getT();
  const p = t.marketing.pricing;
  return (
    <>
      <PageIntro eyebrow={p.eyebrow} title={p.title} description={p.body} />
      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Alert tone="info" className="mx-auto mb-10 max-w-2xl">
            <Info />
            <p>{p.notice}</p>
          </Alert>
          <PricingGrid />
          <div className="mx-auto mt-14 grid max-w-3xl gap-4 text-sm sm:grid-cols-3">
            {p.costs.map(([k, v]) => (
              <div key={k} className="rounded-xl border border-border bg-surface p-4 text-center">
                <p className="text-muted">{k}</p>
                <p className="mt-1 font-semibold">{v}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-subtle">{p.costsNote}</p>
        </div>
      </section>
      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-5 text-xl font-semibold tracking-tight">{p.compareTitle}</h2>
          <PlanComparison />
        </div>
      </section>
      <section className="px-4 pb-24 sm:px-6">
        <Faq />
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { Info } from "lucide-react";
import { PageIntro } from "@/components/marketing/page-intro";
import { Faq, PricingGrid } from "@/components/marketing/sections";
import { Alert } from "@/components/ui/surfaces";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start on the Free plan. Pro and Team plans are coming soon.",
};

export default function PricingPage() {
  return (
    <>
      <PageIntro
        eyebrow="Pricing"
        title="Simple plans, measured in credits."
        description="Every AI generation costs a few credits. Credits are only consumed when a generation succeeds and reset each calendar month."
      />
      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Alert tone="info" className="mx-auto mb-10 max-w-2xl">
            <Info />
            <p>
              Paid plans are not on sale yet and no payment details are collected. Join the waitlist to hear when Pro
              and Team open.
            </p>
          </Alert>
          <PricingGrid />
          <div className="mx-auto mt-14 grid max-w-3xl gap-4 text-sm sm:grid-cols-3">
            {[
              ["Campaign", "5 credits"],
              ["Image prompt", "2 credits"],
              ["Assistant reply", "1 credit"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-border bg-surface p-4 text-center">
                <p className="text-muted">{k}</p>
                <p className="mt-1 font-semibold">{v}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-subtle">Default costs; the current cost is shown in the app before you generate.</p>
        </div>
      </section>
      <section className="px-4 pb-24 sm:px-6">
        <Faq />
      </section>
    </>
  );
}

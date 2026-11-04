import { Suspense } from "react";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { HeaderAccount, HeaderAccountFallback } from "@/components/marketing/header-account";
import { MotionProvider } from "@/components/marketing/reveal";

export default function MarketingLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <MotionProvider>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader
          account={
            <Suspense fallback={<HeaderAccountFallback />}>
              <HeaderAccount />
            </Suspense>
          }
          mobileAccount={
            <Suspense fallback={<HeaderAccountFallback mobile />}>
              <HeaderAccount mobile />
            </Suspense>
          }
        />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </div>
    </MotionProvider>
  );
}

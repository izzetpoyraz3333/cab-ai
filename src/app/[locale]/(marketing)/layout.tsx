import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { MotionProvider } from "@/components/marketing/reveal";

export default function MarketingLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <MotionProvider>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </div>
    </MotionProvider>
  );
}

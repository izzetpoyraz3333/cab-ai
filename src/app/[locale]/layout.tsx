import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { CookieNotice } from "@/components/layout/cookie-notice";
import { ServiceWorkerRegistration } from "@/components/layout/service-worker";
import { siteConfig } from "@/config/site";
import { I18nProvider } from "@/i18n/client";
import { intlLocale, locales } from "@/i18n/config";
import { getT } from "@/i18n/server";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: t.meta.title, template: `%s · ${siteConfig.name}` },
    description: t.meta.description,
    openGraph: { title: siteConfig.name, description: t.meta.description, type: "website", locale: intlLocale[locale].replace("-", "_") },
    alternates: { languages: { en: "/en", tr: "/tr" } },
    icons: { apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "VYRA", statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = {
  themeColor: "#09090f",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const { t, locale } = await getT();
  return (
    <html lang={locale} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      {/* Browser extensions often add attributes to <body> before React hydrates; this only
          ignores attribute differences on <body> itself, not in the page content. */}
      <body className="min-h-full" suppressHydrationWarning>
        <I18nProvider locale={locale}>
          <a
            href="#main"
            className="sr-only z-[100] rounded-md bg-accent px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            {t.common.skipToContent}
          </a>
          {children}
          <CookieNotice />
          <ServiceWorkerRegistration />
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast: "!bg-surface-raised !border-border-strong !text-text",
                description: "!text-muted",
              },
            }}
          />
        </I18nProvider>
      </body>
    </html>
  );
}

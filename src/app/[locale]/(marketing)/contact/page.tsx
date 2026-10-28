import type { Metadata } from "next";
import { Suspense } from "react";
import { Mail } from "lucide-react";
import { ContactForm } from "@/components/marketing/contact-form";
import { PageIntro } from "@/components/marketing/page-intro";
import { Skeleton } from "@/components/ui/surfaces";
import { siteConfig } from "@/config/site";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.marketing.contact.metaTitle, description: t.marketing.contact.metaDescription };
}

const TOPICS = new Set(["general", "pro", "team", "support", "feedback"]);

export default async function ContactPage(props: PageProps<"/[locale]/contact">) {
  const { t } = await getT();
  const c = t.marketing.contact;
  return (
    <>
      <PageIntro eyebrow={c.eyebrow} title={c.title} description={c.body} />
      <section className="px-4 pb-24 sm:px-6">
        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-[1fr_260px]">
          <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <Suspense fallback={<Skeleton className="h-80" />}>
              <ContactBody searchParams={props.searchParams} />
            </Suspense>
          </div>
          <aside className="space-y-4 text-sm">
            <div className="rounded-2xl border border-border p-5">
              <Mail className="size-4 text-accent-text" aria-hidden />
              <p className="mt-3 font-medium">{c.preferEmail}</p>
              <a href={`mailto:${siteConfig.contactEmail}`} className="mt-1 block text-muted hover:text-text">
                {siteConfig.contactEmail}
              </a>
            </div>
            <p className="px-1 text-xs text-subtle">{c.privacyNote}</p>
          </aside>
        </div>
      </section>
    </>
  );
}

async function ContactBody({ searchParams }: Pick<PageProps<"/[locale]/contact">, "searchParams">) {
  const { topic } = await searchParams;
  return <ContactForm defaultTopic={typeof topic === "string" && TOPICS.has(topic) ? topic : "general"} />;
}

import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro, Prose } from "@/components/marketing/page-intro";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.marketing.about.metaTitle, description: t.marketing.about.metaDescription };
}

export default async function AboutPage() {
  const { t } = await getT();
  const a = t.marketing.about;
  return (
    <>
      <PageIntro eyebrow={a.eyebrow} title={a.title} description={a.body} />
      <Prose>
        {a.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <h2>{a.principlesTitle}</h2>
        <ul>
          {a.principles.map(([title, body]) => (
            <li key={title}>
              <strong>{title}</strong> {body}
            </li>
          ))}
        </ul>
        <h2>{t.marketing.roadmap.title}</h2>
        <ul>
          {t.marketing.roadmap.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{t.marketing.roadmap.body}</p>
        <h2>{a.statusTitle}</h2>
        <p>
          {a.status} <Link href="/contact">{a.contactLink}</Link>.
        </p>
      </Prose>
    </>
  );
}

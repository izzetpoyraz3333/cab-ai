import { siteConfig } from "@/config/site";
import { fmt } from "@/i18n/format";
import { PageIntro, Prose } from "./page-intro";

type Section = { h: string; p?: string; list?: string[] };

/** Renders a legal document from dictionary sections. */
export function LegalPage({ eyebrow, title, draft, sections }: { eyebrow: string; title: string; draft: string; sections: Section[] }) {
  return (
    <>
      <PageIntro eyebrow={eyebrow} title={title} description={draft} />
      <Prose>
        {sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p && <p>{fmt(s.p, { email: siteConfig.contactEmail })}</p>}
            {s.list && (
              <ul>
                {s.list.map((item) => (
                  <li key={item}>{fmt(item, { email: siteConfig.contactEmail })}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </Prose>
    </>
  );
}

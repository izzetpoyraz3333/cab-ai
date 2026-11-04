import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { getT } from "@/i18n/server";

export async function SiteFooter() {
  const { t } = await getT();
  const f = t.marketing.footer;
  const columns = [
    {
      title: f.product,
      links: [
        { label: f.features, href: "/features" },
        { label: f.pricing, href: "/pricing" },
        { label: f.startCreating, href: "/register" },
      ],
    },
    {
      title: f.company,
      links: [
        { label: f.about, href: "/about" },
        { label: f.contact, href: "/contact" },
        { label: f.built, href: "/built" },
        { label: f.status, href: "/status" },
      ],
    },
    {
      title: f.legal,
      links: [
        { label: f.privacy, href: "/privacy" },
        { label: f.terms, href: "/terms" },
      ],
    },
  ];
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm text-muted">{f.tagline}</p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-xs font-medium tracking-wide text-subtle uppercase">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-muted transition-colors hover:text-text">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-subtle sm:px-6">{f.copyright}</p>
      </div>
    </footer>
  );
}

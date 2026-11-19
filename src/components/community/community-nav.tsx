import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";

const TABS = [
  { id: "showcase", href: "/community" },
  { id: "prompts", href: "/community/prompts" },
  { id: "challenges", href: "/community/challenges" },
  { id: "search", href: "/community/search" },
] as const;

/** Section tabs shared by the community pages. */
export async function CommunityNav({ current }: { current: (typeof TABS)[number]["id"] }) {
  const { t } = await getT();
  const labels = { showcase: t.community.showcase, prompts: t.community.prompts, challenges: t.challenges.tab, search: t.search.tab };
  return (
    <nav aria-label={t.community.title} className="mb-8 flex flex-wrap justify-center gap-2">
      {TABS.map((tab) => (
        <Button key={tab.id} asChild size="sm" variant={tab.id === current ? "primary" : "secondary"}>
          <Link href={tab.href} aria-current={tab.id === current ? "page" : undefined}>
            {labels[tab.id]}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

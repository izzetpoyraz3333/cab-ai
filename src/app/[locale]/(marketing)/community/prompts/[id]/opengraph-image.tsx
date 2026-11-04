import { fmt, getDictionary } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { getShareCard } from "@/lib/data/community";
import { OG_SIZE, shareCard } from "@/lib/og/share-card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "VYRA AI community prompt";

// Route handlers can't read next/root-params yet, so the language comes from the route params.
export default async function Image({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id, locale } = await params;
  const t = getDictionary(isLocale(locale) ? locale : "en");
  const card = await getShareCard("prompt", id);
  if (!card) return shareCard({ label: t.community.title, title: t.community.promptsTitle, subtitle: t.community.promptsDescription });
  return shareCard({
    label: (t.options.promptCategories as Record<string, string>)[card.category] ?? t.community.promptMeta,
    title: card.title,
    subtitle: card.subtitle,
    author: card.username ? (card.display_name ?? `@${card.username}`) : t.community.curated,
    stat: fmt(t.community.likeCount, { n: card.likes }),
  });
}

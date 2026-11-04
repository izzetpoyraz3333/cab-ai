import { fmt, getDictionary } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { getShareCard } from "@/lib/data/community";
import type { PostKind } from "@/lib/db/types";
import { OG_SIZE, shareCard } from "@/lib/og/share-card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "VYRA AI community post";

// Route handlers can't read next/root-params yet, so the language comes from the route params.
export default async function Image({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id, locale } = await params;
  const t = getDictionary(isLocale(locale) ? locale : "en");
  const card = await getShareCard("post", id);
  if (!card) return shareCard({ label: t.community.title, title: t.community.showcase, subtitle: t.community.description });
  return shareCard({
    label: t.community.kinds[card.category as PostKind] ?? t.community.postMeta,
    title: card.title,
    subtitle: card.subtitle,
    author: card.display_name ?? (card.username ? `@${card.username}` : null),
    stat: fmt(t.community.likeCount, { n: card.likes }),
  });
}

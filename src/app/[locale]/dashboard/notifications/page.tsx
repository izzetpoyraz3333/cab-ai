import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, Bell, BookmarkPlus, Heart, MessageCircle, MessageSquareQuote, UserPlus, type LucideIcon } from "lucide-react";
import { Avatar } from "@/components/community/cards";
import { MarkAllReadButton } from "@/components/community/interactions";
import { ListSkeleton } from "@/components/dashboard/page-skeleton";
import { Pagination } from "@/components/dashboard/pagination";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/surfaces";
import { relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { listNotifications, type NotificationItem } from "@/lib/data/community";
import type { NotificationType } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.notifications.metaTitle };
}

const ICONS: Record<NotificationType, LucideIcon> = {
  prompt_like: Heart,
  post_like: Heart,
  prompt_comment: MessageCircle,
  post_comment: MessageCircle,
  follow: UserPlus,
  prompt_fork: BookmarkPlus,
  share_comment: MessageSquareQuote,
  share_approval: BadgeCheck,
};

function hrefFor(n: NotificationItem) {
  if (n.type === "follow" && n.actor) return `/u/${n.actor.username}`;
  if (n.targetType === "prompt" && n.targetId) return `/community/prompts/${n.targetId}`;
  if (n.targetType === "post" && n.targetId) return `/community/posts/${n.targetId}`;
  if (n.targetType === "asset" && n.targetId) return `/dashboard/library/${n.targetId}`;
  return "/community";
}

export default async function NotificationsPage(props: PageProps<"/[locale]/dashboard/notifications">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t.notifications.title} description={t.notifications.description} />
      <Suspense fallback={<ListSkeleton />}>
        <NotificationList searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function NotificationList({ searchParams }: Pick<PageProps<"/[locale]/dashboard/notifications">, "searchParams">) {
  const { page } = await searchParams;
  const [list, { t, locale }] = await Promise.all([listNotifications({ page: typeof page === "string" ? page : undefined }), getT()]);
  const n = t.notifications;
  if (list.items.length === 0) return <EmptyState icon={Bell} title={n.empty} description={n.emptyBody} />;
  const unread = list.items.some((x) => !x.read);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <MarkAllReadButton disabled={!unread} />
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
        {list.items.map((item) => {
          const Icon = ICONS[item.type];
          const actor = item.actor ? item.actor.display_name || `@${item.actor.username}` : n.someone;
          // Templates may contain {actor} and/or {target} (client feedback has no actor).
          const parts = n.types[item.type].split(/(\{actor\}|\{target\})/);
          return (
            <li key={item.id}>
              <Link href={hrefFor(item)} className={cn("flex items-start gap-3 p-4 transition-colors hover:bg-surface-hover", !item.read && "bg-accent-soft/30")}>
                <Avatar name={actor} src={item.actor?.avatar_url} />
                <span className="min-w-0 flex-1 text-sm">
                  {parts.map((part, i) =>
                    part === "{actor}" ? (
                      <strong key={i} className="font-medium">
                        {actor}
                      </strong>
                    ) : part === "{target}" ? (
                      item.targetTitle ? (
                        <strong key={i} className="font-medium">
                          “{item.targetTitle}”
                        </strong>
                      ) : null
                    ) : (
                      <span key={i}>{part}</span>
                    ),
                  )}
                  <span className="mt-1 flex items-center gap-2 text-xs text-subtle">
                    <Icon className="size-3.5" aria-hidden /> {relativeTime(item.created_at, locale)}
                    {!item.read && <Badge tone="accent">{n.unread}</Badge>}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-6">
        <Pagination page={list.page} pageCount={list.pageCount} basePath="/dashboard/notifications" />
      </div>
    </>
  );
}

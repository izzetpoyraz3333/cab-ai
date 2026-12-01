import Link from "next/link";
import { Box, Heart, Megaphone, MessageCircle, BookmarkPlus, Sparkles, Wand2, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatNumber, relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import type { Author, CommunityPost, CommunityPrompt } from "@/lib/data/community";
import type { PostKind } from "@/lib/db/types";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

export const postKindIcons: Record<PostKind, LucideIcon> = { campaign: Megaphone, visual_prompt: Wand2, scene_3d: Box };

export const authorName = (a: Author | null, fallback: string) => a?.display_name || (a ? `@${a.username}` : fallback);

function initials(name: string) {
  return (
    name
      .replace(/^@/, "")
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small same-origin or Google profile photo
      <img src={src} alt="" aria-hidden className={cn("size-8 shrink-0 rounded-full object-cover", className)} />
    );
  }
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-text", className)}>
      {initials(name)}
    </span>
  );
}

/** Author line: links to the public profile; curated system content has no author. */
export async function AuthorChip({ author, className }: { author: Author | null; className?: string }) {
  const { t } = await getT();
  const name = authorName(author, t.community.curated);
  const body = (
    <>
      <Avatar name={author ? name : "Cab Ai"} src={author?.avatar_url} className="size-6 text-[10px]" />
      <span className="truncate">{name}</span>
    </>
  );
  return author ? (
    <Link href={`/u/${author.username}`} className={cn("relative z-10 inline-flex min-w-0 items-center gap-2 text-xs text-muted hover:text-text", className)}>
      {body}
    </Link>
  ) : (
    <span className={cn("inline-flex min-w-0 items-center gap-2 text-xs text-muted", className)}>
      {body}
      <Sparkles className="size-3 text-accent-text" aria-hidden />
    </span>
  );
}

function Stat({ icon: Icon, value, label, locale }: { icon: LucideIcon; value: number; label: string; locale: Locale }) {
  return (
    <span className="inline-flex items-center gap-1" title={label}>
      <Icon className="size-3.5" aria-hidden />
      <span aria-hidden>{formatNumber(value, locale)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export async function PromptCard({ prompt }: { prompt: CommunityPrompt }) {
  const { t, locale } = await getT();
  const c = t.community;
  return (
    <li className="group relative flex flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="neutral">{(t.options.promptCategories as Record<string, string>)[prompt.category] ?? prompt.category}</Badge>
        {prompt.recentLikes > 0 && <Badge tone="accent">{fmt(c.weekLikes, { n: prompt.recentLikes })}</Badge>}
      </div>
      <h3 className="mt-3 font-semibold">
        <Link href={`/community/prompts/${prompt.id}`} className="after:absolute after:inset-0 after:rounded-xl">
          {prompt.title}
        </Link>
      </h3>
      {prompt.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{prompt.description}</p>}
      <p className="mt-3 line-clamp-3 flex-1 rounded-lg bg-bg-subtle p-3 font-mono text-xs leading-relaxed text-muted">{prompt.template}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <AuthorChip author={prompt.author} />
        <span className="flex shrink-0 items-center gap-3 text-xs text-subtle">
          <Stat icon={Heart} value={prompt.like_count} locale={locale} label={fmt(c.likeCount, { n: prompt.like_count })} />
          <Stat icon={BookmarkPlus} value={prompt.fork_count} locale={locale} label={fmt(c.forkCount, { n: prompt.fork_count })} />
          <Stat icon={MessageCircle} value={prompt.comment_count} locale={locale} label={fmt(c.commentCount, { n: prompt.comment_count })} />
        </span>
      </div>
    </li>
  );
}

export async function PostCard({ post, rank }: { post: CommunityPost; rank?: number }) {
  const { t, locale } = await getT();
  const c = t.community;
  const Icon = postKindIcons[post.kind];
  const [bg, ...colors] = post.swatches;
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong">
      <div
        className="relative flex h-32 items-end gap-1.5 p-4"
        style={bg ? { background: `radial-gradient(circle at 30% 20%, ${colors[0] ?? bg}55, ${bg})` } : undefined}
        aria-hidden
      >
        {!bg && <div className="absolute inset-0 bg-gradient-to-br from-accent-soft via-surface-raised to-bg-subtle" />}
        <Icon className="relative size-5 text-accent-text" />
        {rank !== undefined && (
          <span
            className={cn(
              "relative grid size-7 place-items-center rounded-full font-mono text-xs font-semibold",
              rank === 1 ? "bg-warning text-black" : rank <= 3 ? "bg-surface-raised text-text ring-1 ring-border-strong" : "bg-bg/70 text-muted",
            )}
          >
            {rank}
          </span>
        )}
        <span className="relative ml-auto flex gap-1">
          {colors.map((col) => (
            <span key={col} className="size-4 rounded-full border border-white/20" style={{ background: col }} />
          ))}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <span className="text-xs text-subtle">{c.kinds[post.kind]}</span>
        <h3 className="mt-1 line-clamp-2 font-semibold">
          {rank !== undefined && <span className="sr-only">{fmt(c.rank, { n: rank })}: </span>}
          <Link href={`/community/posts/${post.id}`} className="after:absolute after:inset-0">
            {post.title}
          </Link>
        </h3>
        <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-muted">{post.caption || post.preview}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <AuthorChip author={post.author} />
          <span className="flex shrink-0 items-center gap-3 text-xs text-subtle">
            <Stat icon={Heart} value={post.like_count} locale={locale} label={fmt(c.likeCount, { n: post.like_count })} />
            <Stat icon={MessageCircle} value={post.comment_count} locale={locale} label={fmt(c.commentCount, { n: post.comment_count })} />
          </span>
        </div>
        <p className="mt-2 text-[11px] text-subtle">{relativeTime(post.created_at, locale)}</p>
      </div>
    </li>
  );
}

/** Link-based tabs (no client JS): each option keeps the other query parameters. */
export function QueryTabs({
  label,
  param,
  options,
  current,
  basePath,
  query,
}: {
  label: string;
  param: string;
  options: { value: string; label: string }[];
  current: string;
  basePath: string;
  query: Record<string, string | undefined>;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
      {options.map((o) => {
        const params = new URLSearchParams(Object.entries({ ...query, [param]: o.value, page: undefined }).filter((e): e is [string, string] => Boolean(e[1])));
        const active = o.value === current;
        return (
          <Link
            key={o.value}
            href={`${basePath}${params.size ? `?${params}` : ""}`}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-[13px] text-muted transition-colors hover:text-text", active && "bg-surface-raised text-text shadow-sm")}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}

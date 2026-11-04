import "server-only";
import type { Locale } from "@/i18n/config";
import { relativeTime } from "@/i18n/format";
import type { CommunityComment } from "@/lib/data/community";
import type { CommentView } from "./interactions";

/** Shape comments for the client thread (names and times resolved on the server). */
export function toCommentViews(comments: CommunityComment[], locale: Locale, fallbackName: string): CommentView[] {
  return comments.map((m) => ({
    id: m.id,
    user_id: m.user_id,
    body: m.body,
    created_at: m.created_at,
    authorName: m.author?.display_name || (m.author ? `@${m.author.username}` : fallbackName),
    authorUsername: m.author?.username ?? null,
    when: relativeTime(m.created_at, locale),
  }));
}

import "server-only";
import {
  contextOf,
  getSessionUser,
  requireUser,
  type SessionUser,
} from "@/lib/auth/session";
import { asAnon, asUser, many, one, type Tx } from "@/lib/db";
import type {
  ChallengeRow,
  CommentRow,
  Json,
  NotificationType,
  PostKind,
  ProfileCard,
  PromptTemplateRow,
} from "@/lib/db/types";
import {
  isUuid,
  paginated,
  parsePage,
  sanitizeSearch,
  type Paginated,
} from "./shared";

/*
 * Community reads. Signed-in visitors read as `authenticated` (so they also see their own
 * hidden or private rows where RLS allows), everyone else as `anon`. RLS decides what is
 * public: hidden content and suspended authors never come back. Author data comes from the
 * `profile_cards` view, which has no email.
 */

export const COMMUNITY_PAGE_SIZE = 24;
const PROMPT_SORTS = ["top", "trending", "new"] as const;
const POST_SORTS = ["trending", "new", "following"] as const;
export type PromptSort = (typeof PROMPT_SORTS)[number];
export type PostSort = (typeof POST_SORTS)[number];
export const parsePromptSort = (v: unknown): PromptSort =>
  (PROMPT_SORTS as readonly unknown[]).includes(v) ? (v as PromptSort) : "top";
export const parsePostSort = (v: unknown): PostSort =>
  (POST_SORTS as readonly unknown[]).includes(v) ? (v as PostSort) : "trending";

type Viewer = Pick<SessionUser, "id"> | null;

/** Run a read as the visitor. A session still waiting for its second factor reads as anon. */
async function read<T>(fn: (tx: Tx, viewer: Viewer) => Promise<T>): Promise<T> {
  const user = await getSessionUser();
  if (user && !user.mfaPending)
    return asUser(contextOf(user), (tx) => fn(tx, user));
  return asAnon((tx) => fn(tx, null));
}

export type Author = Pick<
  ProfileCard,
  "username" | "display_name" | "avatar_url"
>;
const authorOf = (r: {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}): Author | null =>
  r.username
    ? {
        username: r.username,
        display_name: r.display_name,
        avatar_url: r.avatar_url,
      }
    : null;

// ---------------------------------------------------------------- prompts

export type CommunityPrompt = Pick<
  PromptTemplateRow,
  | "id"
  | "user_id"
  | "title"
  | "description"
  | "category"
  | "template"
  | "variables"
  | "language"
  | "tags"
  | "visibility"
  | "like_count"
  | "fork_count"
  | "comment_count"
  | "published_at"
  | "created_at"
> & { author: Author | null; liked: boolean; recentLikes: number };

const PROMPT_COLUMNS = `t.id, t.user_id, t.title, t.description, t.category, t.template, t.variables, t.language, t.tags, t.visibility,
  t.like_count, t.fork_count, t.comment_count, t.published_at, t.created_at, c.username, c.display_name, c.avatar_url,
  coalesce(r.likes, 0) as recent_likes`;

type PromptRow = Omit<CommunityPrompt, "author" | "liked" | "recentLikes"> & {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  recent_likes: number;
  liked: boolean;
  total?: number;
};

/** Drop the window-function row total from a result row. */
function withoutTotal<T extends { total?: number }>(row: T): Omit<T, "total"> {
  const copy = { ...row };
  delete copy.total;
  return copy;
}

const toPrompt = (r: PromptRow): CommunityPrompt => {
  const { username, display_name, avatar_url, recent_likes, ...rest } =
    withoutTotal(r);
  return {
    ...rest,
    author: authorOf({ username, display_name, avatar_url }),
    recentLikes: recent_likes,
  };
};

/**
 * `liked` for the viewer; anon has no access to likes at all, so it's a constant there.
 * The viewer id is always bound as a parameter; `($n::uuid is null or true)` in the queries
 * below keeps its type known to Postgres when the anon variant doesn't otherwise use it.
 */
const likedExpr = (
  viewer: Viewer,
  table: "prompt_likes" | "post_likes",
  col: string,
  ref: string,
  param: string,
) =>
  viewer
    ? `exists (select 1 from public.${table} l where l.${col} = ${ref} and l.user_id = ${param})`
    : "false";

export async function listCommunityPrompts(params: {
  sort?: unknown;
  category?: string;
  language?: string;
  q?: string;
  page?: string;
  authorId?: string;
  tag?: string;
}) {
  const sort = parsePromptSort(params.sort);
  const page = parsePage(params.page);
  return read(async (tx, viewer) => {
    const args: unknown[] = [viewer?.id ?? null];
    const conds = [
      "t.visibility in ('public', 'system')",
      "t.hidden_at is null",
    ];
    const q = sanitizeSearch(params.q);
    if (q) {
      args.push(`%${q}%`);
      conds.push(
        `(t.title ilike $${args.length} or t.description ilike $${args.length} or array_to_string(t.tags, ' ') ilike $${args.length})`,
      );
    }
    if (params.category) {
      args.push(params.category);
      conds.push(`t.category = $${args.length}`);
    }
    const tag = normalizeTag(params.tag);
    if (tag) {
      args.push(tag);
      conds.push(`$${args.length} = any(t.tags)`);
    }
    if (params.language) {
      args.push(params.language);
      conds.push(`t.language = $${args.length}`);
    }
    if (params.authorId && isUuid(params.authorId)) {
      args.push(params.authorId);
      conds.push(`t.user_id = $${args.length}`);
    }
    const order =
      sort === "new"
        ? "coalesce(t.published_at, t.created_at) desc"
        : sort === "trending"
          ? "recent_likes desc, t.like_count desc, coalesce(t.published_at, t.created_at) desc"
          : "t.like_count desc, t.fork_count desc, coalesce(t.published_at, t.created_at) desc";
    args.push(COMMUNITY_PAGE_SIZE, (page - 1) * COMMUNITY_PAGE_SIZE);
    const rows = await many<PromptRow>(
      tx,
      `select ${PROMPT_COLUMNS}, ${likedExpr(viewer, "prompt_likes", "template_id", "t.id", "$1")} as liked, count(*) over () as total
         from public.prompt_templates t
         left join public.profile_cards c on c.id = t.user_id
         left join public.recent_like_counts('prompt', 7) r on r.target_id = t.id
        where ${conds.join(" and ")} and ($1::uuid is null or true)
        order by ${order}, t.id
        limit $${args.length - 1} offset $${args.length}`,
      args,
    );
    return paginated(
      rows.map(toPrompt),
      Number(rows[0]?.total ?? 0),
      page,
      COMMUNITY_PAGE_SIZE,
    );
  });
}

export async function getCommunityPrompt(id: string) {
  if (!isUuid(id)) return null;
  return read(async (tx, viewer) => {
    const row = await one<PromptRow>(
      tx,
      `select ${PROMPT_COLUMNS}, ${likedExpr(viewer, "prompt_likes", "template_id", "t.id", "$2")} as liked
         from public.prompt_templates t
         left join public.profile_cards c on c.id = t.user_id
         left join public.recent_like_counts('prompt', 7) r on r.target_id = t.id
        where t.id = $1 and t.visibility in ('public', 'system') and t.hidden_at is null and ($2::uuid is null or true)`,
      [id, viewer?.id ?? null],
    );
    if (!row) return null;
    const comments = await listComments(tx, "prompt", id);
    // "Remix of …": only when the source is itself public and visible.
    const remixOf = await one<{ id: string; title: string; username: string | null; display_name: string | null; avatar_url: string | null }>(
      tx,
      `select s.id, s.title, c.username, c.display_name, c.avatar_url
         from public.prompt_templates t
         join public.prompt_templates s on s.id = t.source_template_id
         left join public.profile_cards c on c.id = s.user_id
        where t.id = $1 and s.visibility in ('public', 'system') and s.hidden_at is null`,
      [id],
    );
    return {
      prompt: toPrompt(row),
      comments,
      viewerId: viewer?.id ?? null,
      remixOf: remixOf ? { id: remixOf.id, title: remixOf.title, author: authorOf(remixOf) } : null,
    };
  });
}

// ---------------------------------------------------------------- comments

export type CommunityComment = Pick<
  CommentRow,
  "id" | "user_id" | "body" | "created_at"
> & { author: Author | null };

async function listComments(
  tx: Tx,
  targetType: "post" | "prompt",
  targetId: string,
): Promise<CommunityComment[]> {
  const rows = await many<
    CommunityComment & {
      username: string | null;
      display_name: string | null;
      avatar_url: string | null;
    }
  >(
    tx,
    `select m.id, m.user_id, m.body, m.created_at, c.username, c.display_name, c.avatar_url
       from public.comments m
       join public.profile_cards c on c.id = m.user_id
      where m.target_type = $1 and m.target_id = $2 and m.hidden_at is null
      order by m.created_at asc
      limit 200`,
    [targetType, targetId],
  );
  return rows.map(({ username, display_name, avatar_url, ...rest }) => ({
    ...rest,
    author: authorOf({ username, display_name, avatar_url }),
  }));
}

// ---------------------------------------------------------------- posts

export type CommunityPost = {
  id: string;
  user_id: string;
  kind: PostKind;
  title: string;
  caption: string | null;
  tags: string[];
  like_count: number;
  comment_count: number;
  pinned: boolean;
  created_at: string;
  author: Author | null;
  liked: boolean;
  preview: string;
  swatches: string[];
};

type PostRow = Omit<
  CommunityPost,
  "author" | "liked" | "preview" | "swatches"
> & {
  content: Json;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  liked: boolean;
  total?: number;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

/** Short text + colour swatches for cards, derived from the published snapshot. */
export function postPreview(
  kind: PostKind,
  content: Json,
): { preview: string; swatches: string[] } {
  const c = obj(content);
  if (kind === "campaign") {
    const headlines = Array.isArray(c.headlines) ? c.headlines : [];
    return { preview: str(headlines[0]) || str(c.summary), swatches: [] };
  }
  if (kind === "scene_3d") {
    const objects = Array.isArray(c.objects) ? c.objects : [];
    const swatches = [
      ...new Set(
        objects
          .map((o) => str(obj(o).color))
          .filter((x) => /^#[0-9a-f]{6}$/i.test(x)),
      ),
    ].slice(0, 6);
    return {
      preview: str(c.description),
      swatches: [str(c.background), ...swatches].filter(Boolean),
    };
  }
  return { preview: str(c.shortPrompt) || str(c.prompt), swatches: [] };
}

const toPost = (row: PostRow): CommunityPost => {
  const { content, username, display_name, avatar_url, ...rest } =
    withoutTotal(row);
  return {
    ...rest,
    author: authorOf({ username, display_name, avatar_url }),
    ...postPreview(rest.kind, content),
  };
};

const POST_COLUMNS = `p.id, p.user_id, p.kind, p.title, p.caption, p.tags, p.like_count, p.comment_count, p.pinned, p.created_at, p.content,
  c.username, c.display_name, c.avatar_url`;

export async function listPosts(params: {
  sort?: unknown;
  kind?: string;
  page?: string;
  authorId?: string;
  q?: string;
  tag?: string;
}) {
  const sort = parsePostSort(params.sort);
  const page = parsePage(params.page);
  return read(async (tx, viewer) => {
    const args: unknown[] = [viewer?.id ?? null];
    const conds = ["p.hidden_at is null"];
    if (
      params.kind === "campaign" ||
      params.kind === "visual_prompt" ||
      params.kind === "scene_3d"
    ) {
      args.push(params.kind);
      conds.push(`p.kind = $${args.length}`);
    }
    if (params.authorId && isUuid(params.authorId)) {
      args.push(params.authorId);
      conds.push(`p.user_id = $${args.length}`);
    }
    const q = sanitizeSearch(params.q);
    if (q) {
      args.push(`%${q}%`);
      conds.push(
        `(p.title ilike $${args.length} or p.caption ilike $${args.length} or array_to_string(p.tags, ' ') ilike $${args.length})`,
      );
    }
    const tag = normalizeTag(params.tag);
    if (tag) {
      args.push(tag);
      conds.push(`$${args.length} = any(p.tags)`);
    }
    if (sort === "following") {
      if (!viewer)
        return paginated<CommunityPost>([], 0, page, COMMUNITY_PAGE_SIZE);
      conds.push(
        "p.user_id in (select f.followee_id from public.follows f where f.follower_id = $1)",
      );
    }
    // On a profile, the author's pinned posts come first.
    const pinned = params.authorId ? "p.pinned desc, " : "";
    const order =
      pinned +
      (sort === "trending"
        ? "coalesce(r.likes, 0) desc, p.like_count desc, p.created_at desc"
        : "p.created_at desc");
    args.push(COMMUNITY_PAGE_SIZE, (page - 1) * COMMUNITY_PAGE_SIZE);
    const rows = await many<PostRow>(
      tx,
      `select ${POST_COLUMNS}, ${likedExpr(viewer, "post_likes", "post_id", "p.id", "$1")} as liked, count(*) over () as total
         from public.community_posts p
         join public.profile_cards c on c.id = p.user_id
         left join public.recent_like_counts('post', 7) r on r.target_id = p.id
        where ${conds.join(" and ")} and ($1::uuid is null or true)
        order by ${order}, p.id
        limit $${args.length - 1} offset $${args.length}`,
      args,
    );
    return paginated(
      rows.map(toPost),
      Number(rows[0]?.total ?? 0),
      page,
      COMMUNITY_PAGE_SIZE,
    );
  });
}

export async function getPost(id: string) {
  if (!isUuid(id)) return null;
  return read(async (tx, viewer) => {
    const row = await one<PostRow>(
      tx,
      `select ${POST_COLUMNS}, ${likedExpr(viewer, "post_likes", "post_id", "p.id", "$2")} as liked
         from public.community_posts p
         join public.profile_cards c on c.id = p.user_id
        where p.id = $1 and p.hidden_at is null and ($2::uuid is null or true)`,
      [id, viewer?.id ?? null],
    );
    if (!row) return null;
    const comments = await listComments(tx, "post", id);
    return {
      post: toPost(row),
      content: row.content,
      comments,
      viewerId: viewer?.id ?? null,
    };
  });
}

// ---------------------------------------------------------------- profiles

export async function getPublicProfile(username: string) {
  const name = username.toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(name)) return null;
  return read(async (tx, viewer) => {
    const card = await one<ProfileCard>(
      tx,
      "select * from public.profile_cards where username = $1",
      [name],
    );
    if (!card) return null;
    const following = viewer
      ? Boolean(
          await one(
            tx,
            "select 1 from public.follows where follower_id = $1 and followee_id = $2",
            [viewer.id, card.id],
          ),
        )
      : false;
    const stats = await one<{ prompts: number; posts: number; likes: number; remixes: number; wins: number }>(
      tx,
      `select (select count(*) from public.prompt_templates where user_id = $1 and visibility = 'public' and hidden_at is null)::int as prompts,
              (select count(*) from public.community_posts where user_id = $1 and hidden_at is null)::int as posts,
              ((select coalesce(sum(like_count), 0) from public.prompt_templates where user_id = $1 and visibility = 'public')
                + (select coalesce(sum(like_count), 0) from public.community_posts where user_id = $1))::int as likes,
              (select coalesce(sum(fork_count), 0) from public.prompt_templates where user_id = $1 and visibility = 'public')::int as remixes,
              -- Finished challenges whose top entry (most likes, earliest on a tie) is theirs.
              (select count(*) from public.challenges ch
                where ch.ends_at <= now()
                  and (select p.user_id from public.community_posts p
                        where p.challenge_id = ch.id and p.hidden_at is null and p.like_count > 0
                        order by p.like_count desc, p.created_at asc limit 1) = $1)::int as wins`,
      [card.id],
    );
    return {
      card,
      following,
      isMe: viewer?.id === card.id,
      signedIn: viewer !== null,
      stats: stats ?? { prompts: 0, posts: 0, likes: 0, remixes: 0, wins: 0 },
    };
  });
}

/** Creators with the most followers and likes — for the community sidebar. */
export async function listTopCreators(limit = 6) {
  return read((tx) =>
    many<ProfileCard & { likes: number }>(
      tx,
      `select c.*, (coalesce((select sum(like_count) from public.prompt_templates t where t.user_id = c.id and t.visibility = 'public' and t.hidden_at is null), 0)
                  + coalesce((select sum(like_count) from public.community_posts p where p.user_id = c.id and p.hidden_at is null), 0))::int as likes
         from public.profile_cards c
        order by c.follower_count desc, likes desc, c.created_at asc
        limit $1`,
      [Math.min(Math.max(limit, 1), 20)],
    ),
  );
}

// ---------------------------------------------------------------- notifications

export type NotificationItem = {
  id: number;
  type: NotificationType;
  targetType: "prompt" | "post" | "user" | "asset" | null;
  targetId: string | null;
  read: boolean;
  created_at: string;
  actor: Author | null;
  targetTitle: string | null;
};

export async function listNotifications(params: {
  page?: string;
}): Promise<Paginated<NotificationItem>> {
  const user = await requireUser();
  const page = parsePage(params.page);
  return asUser(contextOf(user), async (tx) => {
    const rows = await many<{
      id: number;
      type: NotificationType;
      target_type: NotificationItem["targetType"];
      target_id: string | null;
      read_at: string | null;
      created_at: string;
      username: string | null;
      display_name: string | null;
      avatar_url: string | null;
      target_title: string | null;
      total: number;
    }>(
      tx,
      `select n.id, n.type, n.target_type, n.target_id, n.read_at, n.created_at, c.username, c.display_name, c.avatar_url,
              case n.target_type
                when 'prompt' then (select t.title from public.prompt_templates t where t.id = n.target_id)
                when 'post' then (select p.title from public.community_posts p where p.id = n.target_id)
                when 'asset' then (select a.title from public.generated_assets a where a.id = n.target_id and a.user_id = n.user_id)
              end as target_title,
              count(*) over () as total
         from public.notifications n
         left join public.profile_cards c on c.id = n.actor_id
        where n.user_id = $1
        order by n.created_at desc, n.id desc
        limit $2 offset $3`,
      [user.id, COMMUNITY_PAGE_SIZE, (page - 1) * COMMUNITY_PAGE_SIZE],
    );
    const items = rows.map((r) => ({
      id: r.id,
      type: r.type,
      targetType: r.target_type,
      targetId: r.target_id,
      read: r.read_at !== null,
      created_at: r.created_at,
      actor: authorOf(r),
      targetTitle: r.target_title,
    }));
    return paginated(
      items,
      Number(rows[0]?.total ?? 0),
      page,
      COMMUNITY_PAGE_SIZE,
    );
  });
}

export async function countUnreadNotifications(): Promise<number> {
  const user = await getSessionUser();
  if (!user || user.mfaPending) return 0;
  return asUser(contextOf(user), async (tx) => {
    const r = await one<{ n: number }>(
      tx,
      "select count(*)::int as n from public.notifications where user_id = $1 and read_at is null",
      [user.id],
    );
    return r?.n ?? 0;
  });
}

/** The viewer's own published post for an asset, if any (to show "Shared" instead of "Share"). */
export async function getPostForAsset(assetId: string) {
  if (!isUuid(assetId)) return null;
  const user = await requireUser();
  return asUser(contextOf(user), (tx) =>
    one<{ id: string }>(
      tx,
      "select id from public.community_posts where source_asset_id = $1 and user_id = $2",
      [assetId, user.id],
    ),
  );
}

// ---------------------------------------------------------------- collections

export type CollectionSummary = { id: string; title: string; description: string | null; is_public: boolean; item_count: number; updated_at: string };

/** The signed-in user's collections, newest activity first. */
export async function listMyCollections(): Promise<CollectionSummary[]> {
  const user = await requireUser();
  return asUser(contextOf(user), (tx) =>
    many<CollectionSummary>(
      tx,
      "select id, title, description, is_public, item_count, updated_at from public.collections where user_id = $1 order by updated_at desc",
      [user.id],
    ),
  );
}

/** The viewer's collections with a flag for whether each already holds this item (save dialog). */
export async function collectionsFor(targetType: "prompt" | "post", targetId: string) {
  if (!isUuid(targetId)) return [];
  const user = await requireUser();
  return asUser(contextOf(user), (tx) =>
    many<CollectionSummary & { contains: boolean }>(
      tx,
      `select c.id, c.title, c.description, c.is_public, c.item_count, c.updated_at,
              exists (select 1 from public.collection_items i where i.collection_id = c.id and i.target_type = $2 and i.target_id = $3) as contains
         from public.collections c where c.user_id = $1 order by c.updated_at desc`,
      [user.id, targetType, targetId],
    ),
  );
}

export async function listPublicCollections(userId: string): Promise<CollectionSummary[]> {
  if (!isUuid(userId)) return [];
  return read((tx) =>
    many<CollectionSummary>(
      tx,
      "select id, title, description, is_public, item_count, updated_at from public.collections where user_id = $1 and is_public order by updated_at desc limit 24",
      [userId],
    ),
  );
}

/** A collection with its (still visible) prompts and posts. RLS hides private collections from others. */
export async function getCollection(id: string) {
  if (!isUuid(id)) return null;
  return read(async (tx, viewer) => {
    const collection = await one<CollectionSummary & { user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }>(
      tx,
      `select k.id, k.user_id, k.title, k.description, k.is_public, k.item_count, k.updated_at, c.username, c.display_name, c.avatar_url
         from public.collections k left join public.profile_cards c on c.id = k.user_id
        where k.id = $1`,
      [id],
    );
    if (!collection) return null;
    const prompts = await many<PromptRow>(
      tx,
      `select ${PROMPT_COLUMNS}, ${likedExpr(viewer, "prompt_likes", "template_id", "t.id", "$2")} as liked
         from public.collection_items i
         join public.prompt_templates t on t.id = i.target_id
         left join public.profile_cards c on c.id = t.user_id
         left join public.recent_like_counts('prompt', 7) r on r.target_id = t.id
        where i.collection_id = $1 and i.target_type = 'prompt' and t.visibility in ('public', 'system') and t.hidden_at is null
          and ($2::uuid is null or true)
        order by i.added_at desc`,
      [id, viewer?.id ?? null],
    );
    const posts = await many<PostRow>(
      tx,
      `select ${POST_COLUMNS}, ${likedExpr(viewer, "post_likes", "post_id", "p.id", "$2")} as liked
         from public.collection_items i
         join public.community_posts p on p.id = i.target_id
         join public.profile_cards c on c.id = p.user_id
        where i.collection_id = $1 and i.target_type = 'post' and p.hidden_at is null and ($2::uuid is null or true)
        order by i.added_at desc`,
      [id, viewer?.id ?? null],
    );
    const { username, display_name, avatar_url, ...rest } = collection;
    return {
      collection: rest,
      owner: authorOf({ username, display_name, avatar_url }),
      isOwner: viewer?.id === collection.user_id,
      prompts: prompts.map(toPrompt),
      posts: posts.map(toPost),
    };
  });
}

// ---------------------------------------------------------------- share cards (Open Graph)

/** Public facts for a share image. Read anonymously, so hidden or private content yields null. */
export async function getShareCard(kind: "prompt" | "post", id: string) {
  if (!isUuid(id)) return null;
  return asAnon((tx) =>
    kind === "prompt"
      ? one<{ title: string; subtitle: string | null; username: string | null; display_name: string | null; likes: number; category: string }>(
          tx,
          `select t.title, t.description as subtitle, c.username, c.display_name, t.like_count as likes, t.category
             from public.prompt_templates t left join public.profile_cards c on c.id = t.user_id
            where t.id = $1 and t.visibility in ('public', 'system') and t.hidden_at is null`,
          [id],
        )
      : one<{ title: string; subtitle: string | null; username: string | null; display_name: string | null; likes: number; category: string }>(
          tx,
          `select p.title, p.caption as subtitle, c.username, c.display_name, p.like_count as likes, p.kind as category
             from public.community_posts p join public.profile_cards c on c.id = p.user_id
            where p.id = $1 and p.hidden_at is null`,
          [id],
        ),
  );
}

// ---------------------------------------------------------------- challenges

export type ChallengeStatus = "open" | "upcoming" | "ended";
export type Challenge = Pick<ChallengeRow, "id" | "kind" | "starts_at" | "ends_at"> & {
  title: string;
  body: string;
  status: ChallengeStatus;
  entries: number;
};

type ChallengeQueryRow = ChallengeRow & { entries: number; status: ChallengeStatus };

const CHALLENGE_COLUMNS = `ch.*,
  case when now() < ch.starts_at then 'upcoming' when now() >= ch.ends_at then 'ended' else 'open' end as status,
  (select count(*) from public.community_posts p where p.challenge_id = ch.id and p.hidden_at is null)::int as entries`;

const toChallenge = (r: ChallengeQueryRow, locale: "en" | "tr"): Challenge => ({
  id: r.id,
  kind: r.kind,
  starts_at: r.starts_at,
  ends_at: r.ends_at,
  title: locale === "tr" ? r.title_tr : r.title_en,
  body: locale === "tr" ? r.body_tr : r.body_en,
  status: r.status,
  entries: r.entries,
});

/** Open and upcoming challenges first (soonest end), then the 20 most recent finished ones. */
export async function listChallenges(locale: "en" | "tr"): Promise<Challenge[]> {
  return read(async (tx) => {
    const rows = await many<ChallengeQueryRow>(
      tx,
      `(select ${CHALLENGE_COLUMNS} from public.challenges ch where ch.ends_at > now() order by ch.ends_at asc limit 20)
       union all
       (select ${CHALLENGE_COLUMNS} from public.challenges ch where ch.ends_at <= now() order by ch.ends_at desc limit 20)`,
    );
    return rows.map((r) => toChallenge(r, locale));
  });
}

/** The challenge, its entries ranked by likes (earliest entry wins a tie) and whether the viewer entered. */
export async function getChallenge(id: string, locale: "en" | "tr") {
  if (!isUuid(id)) return null;
  return read(async (tx, viewer) => {
    const row = await one<ChallengeQueryRow>(tx, `select ${CHALLENGE_COLUMNS} from public.challenges ch where ch.id = $1`, [id]);
    if (!row) return null;
    const entries = await many<PostRow>(
      tx,
      `select ${POST_COLUMNS}, ${likedExpr(viewer, "post_likes", "post_id", "p.id", "$2")} as liked
         from public.community_posts p
         join public.profile_cards c on c.id = p.user_id
        where p.challenge_id = $1 and p.hidden_at is null and ($2::uuid is null or true)
        order by p.like_count desc, p.created_at asc, p.id
        limit 60`,
      [id, viewer?.id ?? null],
    );
    const posts = entries.map(toPost);
    return {
      challenge: toChallenge(row, locale),
      entries: posts,
      signedIn: viewer !== null,
      entered: viewer ? posts.some((p) => p.user_id === viewer.id) : false,
    };
  });
}

/** Challenges a member can enter right now — for the publish dialog. */
export async function listOpenChallenges(locale: "en" | "tr"): Promise<Pick<Challenge, "id" | "title" | "kind" | "ends_at">[]> {
  return read(async (tx) => {
    const rows = await many<ChallengeRow>(
      tx,
      "select * from public.challenges where now() >= starts_at and now() < ends_at order by ends_at asc limit 10",
    );
    return rows.map((r) => ({ id: r.id, kind: r.kind, ends_at: r.ends_at, title: locale === "tr" ? r.title_tr : r.title_en }));
  });
}

// ---------------------------------------------------------------- remix tree

export type RemixNode = { id: string; title: string; likeCount: number; author: Author | null; children: RemixNode[] };

/** The public lineage a prompt belongs to, as a tree from its oldest public ancestor (null if it was never remixed). */
export async function getRemixTree(templateId: string): Promise<RemixNode | null> {
  if (!isUuid(templateId)) return null;
  return read(async (tx) => {
    const rows = await many<{ id: string; parent_id: string | null; title: string; like_count: number; username: string | null; display_name: string | null; avatar_url: string | null }>(
      tx,
      `select r.id, r.parent_id, r.title, r.like_count, c.username, c.display_name, c.avatar_url
         from public.remix_tree($1) r left join public.profile_cards c on c.id = r.user_id
        order by r.depth, r.like_count desc`,
      [templateId],
    );
    if (rows.length < 2) return null;
    const nodes = new Map<string, RemixNode>(rows.map((r) => [r.id, { id: r.id, title: r.title, likeCount: r.like_count, author: authorOf(r), children: [] }]));
    for (const r of rows) if (r.parent_id && nodes.has(r.parent_id) && r.id !== rows[0].id) nodes.get(r.parent_id)!.children.push(nodes.get(r.id)!);
    return nodes.get(rows[0].id) ?? null;
  });
}

// ---------------------------------------------------------------- search & tags

/** "#Kahve " → "kahve"; null when it isn't a valid tag (same rule as publishing). */
export function normalizeTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const tag = raw.trim().replace(/^#+/, "").toLowerCase();
  return /^[\p{L}\p{N}_-]{1,30}$/u.test(tag) ? tag : null;
}

/** People and public collections matching a search (prompts and posts use their own lists). */
export async function searchPeopleAndCollections(q: string) {
  const term = sanitizeSearch(q);
  if (!term) return { people: [] as ProfileCard[], collections: [] as { id: string; title: string; description: string | null; item_count: number; username: string | null }[] };
  return read(async (tx) => {
    const like = `%${term}%`;
    const [people, collections] = await Promise.all([
      many<ProfileCard>(
        tx,
        "select * from public.profile_cards where username ilike $1 or display_name ilike $1 order by follower_count desc, created_at limit 12",
        [like],
      ),
      many<{ id: string; title: string; description: string | null; item_count: number; username: string | null }>(
        tx,
        `select k.id, k.title, k.description, k.item_count, c.username
           from public.collections k join public.profile_cards c on c.id = k.user_id
          where k.is_public and (k.title ilike $1 or k.description ilike $1)
          order by k.item_count desc, k.updated_at desc limit 12`,
        [like],
      ),
    ]);
    return { people, collections };
  });
}

/** Most used tags across visible posts and public prompts (for the search page). */
export async function listPopularTags(limit = 24): Promise<{ tag: string; uses: number }[]> {
  return read((tx) =>
    many<{ tag: string; uses: number }>(
      tx,
      `select tag, count(*)::int as uses from (
         select unnest(p.tags) as tag from public.community_posts p where p.hidden_at is null
         union all
         select unnest(t.tags) from public.prompt_templates t where t.visibility in ('public', 'system') and t.hidden_at is null
       ) x group by tag order by uses desc, tag limit $1`,
      [Math.min(Math.max(limit, 1), 60)],
    ),
  );
}

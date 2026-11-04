import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { asAnon, many } from "@/lib/db";
import { publicEnv } from "@/lib/env/public";

/*
 * Public pages for search engines. Content comes from an anonymous read, so RLS guarantees
 * only public, visible material is listed. Built per request (it changes as people share).
 * Turkish versions are the same URLs with a /tr prefix (the proxy serves them in Turkish).
 */

const STATIC = ["/", "/features", "/pricing", "/about", "/contact", "/community", "/community/prompts", "/community/challenges", "/built", "/status", "/privacy", "/terms"];
const LIMIT = 2_000;

function entry(path: string, lastModified?: string, priority = 0.6): MetadataRoute.Sitemap[number] {
  const url = new URL(path, publicEnv.siteUrl).toString();
  const tr = new URL(`/tr${path === "/" ? "" : path}`, publicEnv.siteUrl).toString();
  return { url, lastModified: lastModified ? new Date(lastModified) : undefined, priority, alternates: { languages: { en: url, tr } } };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const rows = await asAnon(async (tx) => ({
    prompts: await many<{ id: string; at: string }>(
      tx,
      `select id, coalesce(updated_at, published_at, created_at) as at from public.prompt_templates
        where visibility in ('public', 'system') and hidden_at is null order by like_count desc limit $1`,
      [LIMIT],
    ),
    posts: await many<{ id: string; at: string }>(
      tx,
      "select id, created_at as at from public.community_posts where hidden_at is null order by created_at desc limit $1",
      [LIMIT],
    ),
    profiles: await many<{ username: string; at: string }>(
      tx,
      "select username, created_at as at from public.profile_cards order by follower_count desc limit $1",
      [LIMIT],
    ),
    collections: await many<{ id: string; at: string }>(
      tx,
      "select id, updated_at as at from public.collections where is_public and item_count > 0 order by updated_at desc limit $1",
      [LIMIT],
    ),
  }));
  return [
    ...STATIC.map((p) => entry(p, undefined, p === "/" ? 1 : 0.8)),
    ...rows.prompts.map((r) => entry(`/community/prompts/${r.id}`, r.at, 0.7)),
    ...rows.posts.map((r) => entry(`/community/posts/${r.id}`, r.at, 0.6)),
    ...rows.profiles.map((r) => entry(`/u/${r.username}`, r.at, 0.5)),
    ...rows.collections.map((r) => entry(`/community/collections/${r.id}`, r.at, 0.4)),
  ];
}

import "server-only";
import { connection } from "next/server";
import { asAnon, many, one } from "@/lib/db";
import { campaignOutputSchema, type CampaignOutput } from "@/lib/validation/campaign";

/*
 * Public read of a shared campaign. Anyone holding the token may read it, so this runs as
 * `anon` through the shared_campaign() function, which returns only presentation fields
 * and counts the view.
 */

export type SharedCampaign = {
  title: string;
  content: CampaignOutput;
  createdAt: string;
  views: number;
  brand: { name: string; colors: string[] } | null;
  author: { username: string | null; display_name: string | null };
};

export async function getSharedCampaign(token: string): Promise<SharedCampaign | null> {
  // Counts views / reads live data: always at request time, never prerendered.
  await connection();
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const row = await asAnon((tx) =>
    one<{ r: { title: string; content: unknown; created_at: string; views: number; brand: SharedCampaign["brand"]; author: SharedCampaign["author"] } | null }>(
      tx,
      "select public.shared_campaign($1) as r",
      [token],
    ),
  );
  const r = row?.r;
  if (!r) return null;
  const content = campaignOutputSchema.safeParse(r.content);
  if (!content.success) return null;
  return { title: r.title, content: content.data, createdAt: r.created_at, views: r.views, brand: r.brand, author: r.author };
}

export type ShareFeedback = { id: string; slide: number; kind: "comment" | "approval"; author_name: string; body: string; created_at: string };

/** The comments and approvals left on a presentation link (visible to anyone holding it). */
export async function listShareFeedback(token: string): Promise<ShareFeedback[]> {
  // Counts views / reads live data: always at request time, never prerendered.
  await connection();
  if (!/^[0-9a-f]{32}$/.test(token)) return [];
  return asAnon((tx) => many<ShareFeedback>(tx, "select id, slide, kind, author_name, body, created_at from public.share_feedback_list($1)", [token]));
}

export type BrandGuide = {
  name: string;
  industry: string | null;
  description: string | null;
  products: string | null;
  audience: string | null;
  tone: string | null;
  personality: string | null;
  language: string | null;
  colors: string[];
  typography: string | null;
  preferred: string[];
  forbidden: string[];
  website: string | null;
  updated_at: string;
  views: number;
};

/** A shared brand guide by token (counts the view). */
export async function getBrandGuide(token: string): Promise<BrandGuide | null> {
  // Counts views / reads live data: always at request time, never prerendered.
  await connection();
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const row = await asAnon((tx) => one<{ g: BrandGuide | null }>(tx, "select public.brand_guide($1) as g", [token]));
  return row?.g ?? null;
}

import "server-only";
import { asAnon, one } from "@/lib/db";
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

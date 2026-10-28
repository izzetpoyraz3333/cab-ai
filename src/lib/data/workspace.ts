import "server-only";
import { requireUser } from "@/lib/auth/session";
import type { AssetType } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { DataError, isUuid, paginated, parsePage, rangeFor, sanitizeSearch } from "./shared";

/*
 * Read-side Data Access Layer for user-owned content. Every function:
 *   1. derives the user from the verified session,
 *   2. queries through the user's RLS client,
 *   3. also filters by user_id (defence in depth + index use).
 */

// ---------------------------------------------------------------- brands

export async function listBrands() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brands")
    .select("id, name, industry, tone_of_voice, brand_colors, preferred_language, updated_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new DataError("brands.list", error);
  return data;
}

export async function getBrand(id: string) {
  if (!isUuid(id)) return null;
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("brands").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) throw new DataError("brands.get", error);
  return data;
}

/** Lightweight lists for <select> menus. */
export async function getPickerOptions() {
  const user = await requireUser();
  const supabase = await createClient();
  const [brands, projects] = await Promise.all([
    supabase.from("brands").select("id, name").eq("user_id", user.id).order("name").limit(100),
    supabase
      .from("projects")
      .select("id, title")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  if (brands.error) throw new DataError("brands.options", brands.error);
  if (projects.error) throw new DataError("projects.options", projects.error);
  return { brands: brands.data, projects: projects.data };
}

// ---------------------------------------------------------------- projects

export async function listProjects(params: { status?: string; q?: string; page?: string }) {
  const user = await requireUser();
  const supabase = await createClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  const status = params.status === "archived" ? "archived" : "active";
  let query = supabase
    .from("projects")
    .select("id, title, description, project_type, status, brand_id, updated_at, created_at, brands(name)", { count: "exact" })
    .eq("user_id", user.id)
    .eq("status", status)
    .order("updated_at", { ascending: false })
    .range(from, to);
  const q = sanitizeSearch(params.q);
  if (q) query = query.ilike("title", `%${q}%`);
  const { data, error, count } = await query;
  if (error) throw new DataError("projects.list", error);
  return { ...paginated(data, count, page), status };
}

export async function getProject(id: string) {
  if (!isUuid(id)) return null;
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("*, brands(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new DataError("projects.get", error);
  return data;
}

// ---------------------------------------------------------------- campaigns

export async function listCampaigns(params: { page?: string }) {
  const user = await requireUser();
  const supabase = await createClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  const { data, error, count } = await supabase
    .from("campaigns")
    .select("id, title, objective, platform, status, created_at, updated_at, brands(name), projects(title)", { count: "exact" })
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .range(from, to);
  if (error) throw new DataError("campaigns.list", error);
  return paginated(data, count, page);
}

export async function getCampaign(id: string) {
  if (!isUuid(id)) return null;
  const user = await requireUser();
  const supabase = await createClient();
  const [campaign, assets] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*, brands(id, name), projects(id, title)")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("generated_assets")
      .select("id, title, content, is_favorite, model, created_at, project_id")
      .eq("campaign_id", id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (campaign.error) throw new DataError("campaigns.get", campaign.error);
  if (assets.error) throw new DataError("campaigns.assets", assets.error);
  return campaign.data ? { ...campaign.data, assets: assets.data } : null;
}

// ---------------------------------------------------------------- assets

const ASSET_TYPES: AssetType[] = ["campaign", "visual_prompt", "assistant_note", "text"];
const SORTS = { newest: ["created_at", false], oldest: ["created_at", true], title: ["title", true] } as const;

export type AssetListParams = {
  q?: string;
  type?: string;
  project?: string;
  favorites?: boolean;
  sort?: string;
  page?: string;
};

export async function listAssets(params: AssetListParams) {
  const user = await requireUser();
  const supabase = await createClient();
  const page = parsePage(params.page);
  const [from, to] = rangeFor(page);
  const [column, ascending] = SORTS[(params.sort as keyof typeof SORTS) ?? "newest"] ?? SORTS.newest;

  let query = supabase
    .from("generated_assets")
    .select("id, asset_type, title, search_text, is_favorite, created_at, project_id, campaign_id, projects(title)", {
      count: "exact",
    })
    .eq("user_id", user.id)
    .order(column, { ascending })
    .range(from, to);

  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`title.ilike.%${q}%,search_text.ilike.%${q}%`);
  if (params.type && (ASSET_TYPES as string[]).includes(params.type)) query = query.eq("asset_type", params.type as AssetType);
  if (params.project && isUuid(params.project)) query = query.eq("project_id", params.project);
  if (params.favorites) query = query.eq("is_favorite", true);

  const { data, error, count } = await query;
  if (error) throw new DataError("assets.list", error);
  return paginated(
    data.map(({ search_text, ...rest }) => ({ ...rest, preview: search_text.slice(0, 220) })),
    count,
    page,
  );
}

export async function getAsset(id: string) {
  if (!isUuid(id)) return null;
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("generated_assets")
    .select("*, projects(id, title), brands(id, name), campaigns(id, title)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new DataError("assets.get", error);
  return data;
}

// ---------------------------------------------------------------- prompt templates

export async function listPromptTemplates(params: { q?: string; category?: string; language?: string; mine?: boolean }) {
  const user = await requireUser();
  const supabase = await createClient();
  let query = supabase
    .from("prompt_templates")
    .select("id, user_id, title, description, category, template, variables, language, tags, visibility, created_at")
    .order("visibility", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(200);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  if (params.category) query = query.eq("category", params.category);
  if (params.language) query = query.eq("language", params.language);
  if (params.mine) query = query.eq("user_id", user.id);
  const { data, error } = await query;
  if (error) throw new DataError("prompts.list", error);
  return data;
}

// ---------------------------------------------------------------- overview

export async function getOverview() {
  const user = await requireUser();
  const supabase = await createClient();
  const [projects, assets, brands, campaigns, jobs] = await Promise.all([
    supabase
      .from("projects")
      .select("id, title, project_type, updated_at", { count: "exact" })
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(4),
    supabase
      .from("generated_assets")
      .select("id, title, asset_type, is_favorite, created_at", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("brands").select("id, name", { count: "exact" }).eq("user_id", user.id).limit(1),
    supabase.from("campaigns").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase
      .from("generation_jobs")
      .select("feature")
      .eq("user_id", user.id)
      .eq("status", "succeeded")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  for (const r of [projects, assets, brands, campaigns, jobs]) if (r.error) throw new DataError("overview", r.error);

  const featureCounts = new Map<string, number>();
  for (const j of jobs.data ?? []) featureCounts.set(j.feature, (featureCounts.get(j.feature) ?? 0) + 1);

  return {
    recentProjects: projects.data ?? [],
    projectCount: projects.count ?? 0,
    recentAssets: assets.data ?? [],
    assetCount: assets.count ?? 0,
    firstBrand: brands.data?.[0] ?? null,
    brandCount: brands.count ?? 0,
    campaignCount: campaigns.count ?? 0,
    topFeatures: [...featureCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
  };
}

export async function getProfile() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, display_name, locale, plan_id, created_at")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new DataError("profile.get", error);
  return data;
}

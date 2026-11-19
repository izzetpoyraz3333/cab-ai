import "server-only";
import { withUser } from "@/lib/auth/session";
import { many, one, type Tx } from "@/lib/db";
import type { AssetType, BrandRow, CampaignRow, GeneratedAssetRow, Json, ProjectRow, PromptTemplateRow } from "@/lib/db/types";
import { isUuid, PAGE_SIZE, paginated, parsePage, rangeFor, sanitizeSearch } from "./shared";

/*
 * Read-side Data Access Layer for user-owned content. Every function:
 *   1. derives the user from the verified session (withUser),
 *   2. runs as the `authenticated` role, so Postgres RLS enforces ownership,
 *   3. also filters by user_id (defence in depth + index use),
 *   4. uses bound parameters only — no string-built SQL from input.
 */

const like = (q: string) => `%${q}%`;
const count = async (tx: Tx, sql: string, params: unknown[]) => (await tx.query<{ n: number }>(sql, params)).rows[0]?.n ?? 0;

// ---------------------------------------------------------------- brands

export async function listBrands() {
  return withUser((tx, user) =>
    many<Pick<BrandRow, "id" | "name" | "industry" | "tone_of_voice" | "brand_colors" | "preferred_language" | "updated_at">>(
      tx,
      `select id, name, industry, tone_of_voice, brand_colors, preferred_language, updated_at
         from public.brands where user_id = $1 order by created_at desc limit 100`,
      [user.id],
    ),
  );
}

export async function getBrand(id: string) {
  if (!isUuid(id)) return null;
  return withUser((tx, user) => one<BrandRow>(tx, "select * from public.brands where id = $1 and user_id = $2", [id, user.id]));
}

/** Lightweight lists for <select> menus. */
export async function getPickerOptions() {
  return withUser(async (tx, user) => {
    const [brands, projects] = await Promise.all([
      many<{ id: string; name: string; brand_colors: string[] }>(tx, "select id, name, brand_colors from public.brands where user_id = $1 order by name limit 100", [user.id]),
      many<{ id: string; title: string }>(
        tx,
        "select id, title from public.projects where user_id = $1 and status = 'active' order by updated_at desc limit 100",
        [user.id],
      ),
    ]);
    return { brands, projects };
  });
}

// ---------------------------------------------------------------- projects

type ProjectListItem = Pick<ProjectRow, "id" | "title" | "description" | "project_type" | "status" | "brand_id" | "updated_at" | "created_at"> & {
  brands: { name: string } | null;
};

export async function listProjects(params: { status?: string; q?: string; page?: string }) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  const status = params.status === "archived" ? "archived" : "active";
  const q = sanitizeSearch(params.q);
  return withUser(async (tx, user) => {
    const where = `p.user_id = $1 and p.status = $2 ${q ? "and p.title ilike $3" : ""}`;
    const args: unknown[] = q ? [user.id, status, like(q)] : [user.id, status];
    const [items, total] = await Promise.all([
      many<ProjectListItem>(
        tx,
        `select p.id, p.title, p.description, p.project_type, p.status, p.brand_id, p.updated_at, p.created_at,
                case when b.id is null then null else json_build_object('name', b.name) end as brands
           from public.projects p left join public.brands b on b.id = p.brand_id
          where ${where} order by p.updated_at desc limit ${PAGE_SIZE} offset ${from}`,
        args,
      ),
      count(tx, `select count(*)::int as n from public.projects p where ${where}`, args),
    ]);
    return { ...paginated(items, total, page), status };
  });
}

export async function getProject(id: string) {
  if (!isUuid(id)) return null;
  return withUser((tx, user) =>
    one<ProjectRow & { brands: { id: string; name: string } | null }>(
      tx,
      `select p.*, case when b.id is null then null else json_build_object('id', b.id, 'name', b.name, 'brand_colors', b.brand_colors) end as brands
         from public.projects p left join public.brands b on b.id = p.brand_id
        where p.id = $1 and p.user_id = $2`,
      [id, user.id],
    ),
  );
}

// ---------------------------------------------------------------- campaigns

export async function listCampaigns(params: { page?: string }) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  return withUser(async (tx, user) => {
    const [items, total] = await Promise.all([
      many<
        Pick<CampaignRow, "id" | "title" | "objective" | "platform" | "status" | "created_at" | "updated_at"> & {
          brands: { name: string } | null;
          projects: { title: string } | null;
        }
      >(
        tx,
        `select c.id, c.title, c.objective, c.platform, c.status, c.created_at, c.updated_at,
                case when b.id is null then null else json_build_object('name', b.name) end as brands,
                case when p.id is null then null else json_build_object('title', p.title) end as projects
           from public.campaigns c
           left join public.brands b on b.id = c.brand_id
           left join public.projects p on p.id = c.project_id
          where c.user_id = $1 order by c.updated_at desc limit ${PAGE_SIZE} offset ${from}`,
        [user.id],
      ),
      count(tx, "select count(*)::int as n from public.campaigns where user_id = $1", [user.id]),
    ]);
    return paginated(items, total, page);
  });
}

export async function getCampaign(id: string) {
  if (!isUuid(id)) return null;
  return withUser(async (tx, user) => {
    const campaign = await one<CampaignRow & { brands: { id: string; name: string; brand_colors: string[] } | null; projects: { id: string; title: string } | null }>(
      tx,
      `select c.*,
              case when b.id is null then null else json_build_object('id', b.id, 'name', b.name) end as brands,
              case when p.id is null then null else json_build_object('id', p.id, 'title', p.title) end as projects
         from public.campaigns c
         left join public.brands b on b.id = c.brand_id
         left join public.projects p on p.id = c.project_id
        where c.id = $1 and c.user_id = $2`,
      [id, user.id],
    );
    if (!campaign) return null;
    const assets = await many<Pick<GeneratedAssetRow, "id" | "title" | "content" | "is_favorite" | "model" | "created_at" | "project_id">>(
      tx,
      `select id, title, content, is_favorite, model, created_at, project_id
         from public.generated_assets where campaign_id = $1 and user_id = $2 order by created_at desc limit 20`,
      [id, user.id],
    );
    return { ...campaign, assets };
  });
}

// ---------------------------------------------------------------- assets

const ASSET_TYPES: AssetType[] = ["campaign", "visual_prompt", "assistant_note", "text", "scene_3d", "brand_check"];
const SORTS: Record<string, string> = { newest: "a.created_at desc", oldest: "a.created_at asc", title: "a.title asc" };

export type AssetListParams = { q?: string; type?: string; project?: string; favorites?: boolean; sort?: string; page?: string };

export async function listAssets(params: AssetListParams) {
  const page = parsePage(params.page);
  const [from] = rangeFor(page);
  const order = SORTS[params.sort ?? "newest"] ?? SORTS.newest;
  return withUser(async (tx, user) => {
    const conds = ["a.user_id = $1"];
    const args: unknown[] = [user.id];
    const q = sanitizeSearch(params.q);
    if (q) {
      args.push(like(q));
      conds.push(`(a.title ilike $${args.length} or a.search_text ilike $${args.length})`);
    }
    if (params.type && (ASSET_TYPES as string[]).includes(params.type)) {
      args.push(params.type);
      conds.push(`a.asset_type = $${args.length}`);
    }
    if (params.project && isUuid(params.project)) {
      args.push(params.project);
      conds.push(`a.project_id = $${args.length}`);
    }
    if (params.favorites) conds.push("a.is_favorite");
    const where = conds.join(" and ");
    const [items, total] = await Promise.all([
      many<{
        id: string;
        asset_type: AssetType;
        title: string;
        preview: string;
        is_favorite: boolean;
        created_at: string;
        project_id: string | null;
        campaign_id: string | null;
        projects: { title: string } | null;
      }>(
        tx,
        `select a.id, a.asset_type, a.title, left(a.search_text, 220) as preview, a.is_favorite, a.created_at,
                a.project_id, a.campaign_id,
                case when p.id is null then null else json_build_object('title', p.title) end as projects
           from public.generated_assets a left join public.projects p on p.id = a.project_id
          where ${where} order by ${order} limit ${PAGE_SIZE} offset ${from}`,
        args,
      ),
      count(tx, `select count(*)::int as n from public.generated_assets a where ${where}`, args),
    ]);
    return paginated(items, total, page);
  });
}

export async function getAsset(id: string) {
  if (!isUuid(id)) return null;
  return withUser((tx, user) =>
    one<
      GeneratedAssetRow & {
        projects: { id: string; title: string } | null;
        brands: { id: string; name: string } | null;
        campaigns: { id: string; title: string } | null;
      }
    >(
      tx,
      `select a.*,
              case when p.id is null then null else json_build_object('id', p.id, 'title', p.title) end as projects,
              case when b.id is null then null else json_build_object('id', b.id, 'name', b.name) end as brands,
              case when c.id is null then null else json_build_object('id', c.id, 'title', c.title) end as campaigns
         from public.generated_assets a
         left join public.projects p on p.id = a.project_id
         left join public.brands b on b.id = a.brand_id
         left join public.campaigns c on c.id = a.campaign_id
        where a.id = $1 and a.user_id = $2`,
      [id, user.id],
    ),
  );
}

// ---------------------------------------------------------------- prompt templates

export async function listPromptTemplates(params: { q?: string; category?: string; language?: string; mine?: boolean }) {
  return withUser((tx, user) => {
    // Workspace view: curated + your own. Other people's public templates live in /community.
    const args: unknown[] = [user.id];
    const conds = ["(visibility = 'system' or user_id = $1)"];
    const q = sanitizeSearch(params.q);
    if (q) {
      args.push(like(q));
      conds.push(`(title ilike $${args.length} or description ilike $${args.length})`);
    }
    if (params.category) {
      args.push(params.category);
      conds.push(`category = $${args.length}`);
    }
    if (params.language) {
      args.push(params.language);
      conds.push(`language = $${args.length}`);
    }
    if (params.mine) conds.push("user_id = $1");
    return many<PromptTemplateRow>(
      tx,
      `select id, user_id, title, description, category, template, variables, language, tags, visibility,
              like_count, fork_count, comment_count, source_template_id, published_at, hidden_at, created_at, updated_at
         from public.prompt_templates where ${conds.join(" and ")}
        order by (visibility = 'system'), like_count desc, created_at desc limit 200`,
      args,
    );
  });
}

// ---------------------------------------------------------------- overview

export async function getOverview() {
  return withUser(async (tx, user) => {
    const [projects, projectCount, assets, assetCount, firstBrand, brandCount, campaignCount, features] = await Promise.all([
      many<Pick<ProjectRow, "id" | "title" | "project_type" | "updated_at">>(
        tx,
        "select id, title, project_type, updated_at from public.projects where user_id = $1 and status = 'active' order by updated_at desc limit 4",
        [user.id],
      ),
      count(tx, "select count(*)::int as n from public.projects where user_id = $1 and status = 'active'", [user.id]),
      many<Pick<GeneratedAssetRow, "id" | "title" | "asset_type" | "is_favorite" | "created_at">>(
        tx,
        "select id, title, asset_type, is_favorite, created_at from public.generated_assets where user_id = $1 order by created_at desc limit 5",
        [user.id],
      ),
      count(tx, "select count(*)::int as n from public.generated_assets where user_id = $1", [user.id]),
      one<{ id: string; name: string }>(tx, "select id, name from public.brands where user_id = $1 order by created_at limit 1", [user.id]),
      count(tx, "select count(*)::int as n from public.brands where user_id = $1", [user.id]),
      count(tx, "select count(*)::int as n from public.campaigns where user_id = $1", [user.id]),
      many<{ feature: string; n: number }>(
        tx,
        `select feature, count(*)::int as n from (
           select feature from public.generation_jobs where user_id = $1 and status = 'succeeded' order by created_at desc limit 200
         ) j group by feature order by n desc limit 3`,
        [user.id],
      ),
    ]);
    return {
      recentProjects: projects,
      projectCount,
      recentAssets: assets,
      assetCount,
      firstBrand,
      brandCount,
      campaignCount,
      topFeatures: features.map((f) => [f.feature, f.n] as [string, number]),
    };
  });
}

export async function getProfile() {
  return withUser((tx, user) =>
    one<{
      id: string;
      email: string | null;
      display_name: string | null;
      username: string;
      bio: string | null;
      avatar_file: string | null;
      locale: "en" | "tr";
      plan_id: string;
      created_at: string;
    }>(
      tx,
      "select id, email, display_name, username, bio, avatar_file, locale, plan_id, created_at from public.profiles where id = $1",
      [user.id],
    ),
  );
}

export type { Json };

// ---------------------------------------------------------------- setup checklist

export type SetupStep = "brand" | "campaign" | "scene" | "share" | "avatar" | "twoFactor";

/** Which getting-started steps the user has done, derived from their own data. */
export async function getSetupProgress(): Promise<Record<SetupStep, boolean>> {
  return withUser(async (tx, user) => {
    const row = await one<{ brand: boolean; campaign: boolean; scene: boolean; share: boolean; avatar: boolean }>(
      tx,
      `select exists (select 1 from public.brands where user_id = $1) as brand,
              exists (select 1 from public.generated_assets where user_id = $1 and asset_type = 'campaign') as campaign,
              exists (select 1 from public.generated_assets where user_id = $1 and asset_type = 'scene_3d') as scene,
              exists (select 1 from public.community_posts where user_id = $1) as share,
              exists (select 1 from public.profiles where id = $1 and (avatar_file is not null or avatar_url is not null)) as avatar`,
      [user.id],
    );
    return {
      brand: Boolean(row?.brand),
      campaign: Boolean(row?.campaign),
      scene: Boolean(row?.scene),
      share: Boolean(row?.share),
      avatar: Boolean(row?.avatar),
      twoFactor: user.mfaEnrolled,
    };
  });
}

// ---------------------------------------------------------------- campaign board

export type BoardCampaign = Pick<CampaignRow, "id" | "title" | "objective" | "platform" | "workflow_stage" | "updated_at"> & {
  brand_name: string | null;
  versions: number;
};

/** The user's campaigns for the workflow board (most recently touched first). */
export async function listBoardCampaigns(): Promise<BoardCampaign[]> {
  return withUser((tx, user) =>
    many<BoardCampaign>(
      tx,
      `select c.id, c.title, c.objective, c.platform, c.workflow_stage, c.updated_at, b.name as brand_name,
              (select count(*) from public.generated_assets a where a.campaign_id = c.id)::int as versions
         from public.campaigns c left join public.brands b on b.id = c.brand_id
        where c.user_id = $1 order by c.updated_at desc limit 200`,
      [user.id],
    ),
  );
}

// ---------------------------------------------------------------- personal stats

export type MyStats = {
  months: { month: string; count: number }[];
  byType: { type: AssetType; count: number }[];
  totals: { assets: number; credits: number; creditsThisMonth: number; successRate: number | null };
  community: { posts: number; likes: number; comments: number; followers: number; prompts: number };
  topPosts: { id: string; title: string; like_count: number; comment_count: number }[];
};

/** The signed-in user's own activity: generations per month (6), by type, credits and community reach. */
export async function getMyStats(): Promise<MyStats> {
  return withUser(async (tx, user) => {
    const [months, byType, jobs, community, topPosts] = await Promise.all([
      many<{ month: string; count: number }>(
        tx,
        `select to_char(m, 'YYYY-MM') as month,
                (select count(*) from public.generated_assets a
                  where a.user_id = $1 and a.created_at >= m and a.created_at < m + interval '1 month')::int as count
           from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') as m
          order by m`,
        [user.id],
      ),
      many<{ type: AssetType; count: number }>(
        tx,
        "select asset_type as type, count(*)::int as count from public.generated_assets where user_id = $1 group by asset_type order by count desc",
        [user.id],
      ),
      one<{ credits: number; credits_month: number; succeeded: number; finished: number }>(
        tx,
        `select coalesce(sum(usage_units) filter (where status = 'succeeded'), 0)::int as credits,
                coalesce(sum(usage_units) filter (where status = 'succeeded' and created_at >= date_trunc('month', now())), 0)::int as credits_month,
                count(*) filter (where status = 'succeeded')::int as succeeded,
                count(*) filter (where status in ('succeeded', 'failed'))::int as finished
           from public.generation_jobs where user_id = $1`,
        [user.id],
      ),
      one<MyStats["community"]>(
        tx,
        `select (select count(*) from public.community_posts where user_id = $1)::int as posts,
                ((select coalesce(sum(like_count), 0) from public.community_posts where user_id = $1)
                  + (select coalesce(sum(like_count), 0) from public.prompt_templates where user_id = $1 and visibility = 'public'))::int as likes,
                ((select coalesce(sum(comment_count), 0) from public.community_posts where user_id = $1)
                  + (select coalesce(sum(comment_count), 0) from public.prompt_templates where user_id = $1 and visibility = 'public'))::int as comments,
                (select follower_count from public.profiles where id = $1)::int as followers,
                (select count(*) from public.prompt_templates where user_id = $1 and visibility = 'public')::int as prompts`,
        [user.id],
      ),
      many<MyStats["topPosts"][number]>(
        tx,
        "select id, title, like_count, comment_count from public.community_posts where user_id = $1 order by like_count desc, comment_count desc, created_at desc limit 5",
        [user.id],
      ),
    ]);
    return {
      months,
      byType,
      totals: {
        assets: byType.reduce((n, r) => n + r.count, 0),
        credits: jobs?.credits ?? 0,
        creditsThisMonth: jobs?.credits_month ?? 0,
        successRate: jobs && jobs.finished > 0 ? Math.round((jobs.succeeded / jobs.finished) * 100) : null,
      },
      community: community ?? { posts: 0, likes: 0, comments: 0, followers: 0, prompts: 0 },
      topPosts,
    };
  });
}

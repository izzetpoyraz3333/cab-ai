"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionT } from "@/i18n/server";
import { LOCALE_COOKIE } from "@/i18n/config";
import { withUser } from "@/lib/auth/session";
import { pgErrorCode, pgErrorMessage, type Tx } from "@/lib/db";
import { extractVariables } from "@/lib/prompts/template";
import { brandSchema, profileSchema, projectSchema, promptTemplateSchema } from "@/lib/validation/entities";
import { failure, invalid, textFields, type ActionState, type MutationResult } from "./types";

/*
 * Write-side actions. Each one re-authenticates (Server Actions are public HTTP
 * endpoints), validates with Zod, and writes as the `authenticated` role, so Postgres
 * RLS enforces ownership even if a check here were missed. All SQL uses bound parameters.
 */

const idSchema = z.uuid();

function dbFailure(t: Dictionary, context: string, error: unknown): string {
  const message = pgErrorMessage(error);
  if (message.includes("plan_limit_brands")) return t.actions.planLimitBrands;
  if (message.includes("plan_limit_projects")) return t.actions.planLimitProjects;
  if (pgErrorCode(error) === "23505" && message.includes("username")) return t.actions.usernameTaken;
  if (pgErrorCode(error) === "42501" || message.includes("row-level security")) return t.actions.noPermission;
  console.error(`[action] ${context}`, pgErrorCode(error));
  return t.actions.saveFailed;
}

/** Run a write; translate database errors into a user-facing message. */
async function attempt<T>(t: Dictionary, context: string, fn: (tx: Tx, userId: string) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await withUser((tx, user) => fn(tx, user.id)) };
  } catch (error) {
    // redirect()/notFound() from requireUser must propagate.
    unstable_rethrow(error);
    return { ok: false, error: dbFailure(t, context, error) };
  }
}

// ---------------------------------------------------------------- brands

const BRAND_FIELDS = [
  "name",
  "description",
  "industry",
  "targetAudience",
  "toneOfVoice",
  "brandPersonality",
  "preferredLanguage",
  "brandColors",
  "typography",
  "preferredPhrases",
  "forbiddenPhrases",
  "products",
  "websiteUrl",
] as const;

export async function saveBrand(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, BRAND_FIELDS);
  const parsed = brandSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const b = parsed.data;
  const cols = [
    b.name,
    b.description ?? null,
    b.industry ?? null,
    b.targetAudience ?? null,
    b.toneOfVoice ?? null,
    b.brandPersonality ?? null,
    b.preferredLanguage,
    b.brandColors,
    b.typography ?? null,
    b.preferredPhrases,
    b.forbiddenPhrases,
    b.products ?? null,
    b.websiteUrl,
  ];

  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const result = await attempt(t, "brand.update", async (tx, userId) =>
      (
        await tx.query(
          `update public.brands set name=$1, description=$2, industry=$3, target_audience=$4, tone_of_voice=$5,
             brand_personality=$6, preferred_language=$7, brand_colors=$8, typography=$9, preferred_phrases=$10,
             forbidden_phrases=$11, products=$12, website_url=$13
           where id = $14 and user_id = $15`,
          [...cols, id, userId],
        )
      ).rowCount,
    );
    if (!result.ok) return failure(result.error, values);
    if (!result.value) return failure(t.actions.itemGone);
    refresh();
    return { status: "success", message: t.actions.brandSaved, values };
  }

  const result = await attempt(t, "brand.insert", async (tx) => {
    const r = await tx.query<{ id: string }>(
      `insert into public.brands (name, description, industry, target_audience, tone_of_voice, brand_personality,
         preferred_language, brand_colors, typography, preferred_phrases, forbidden_phrases, products, website_url)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      cols,
    );
    return r.rows[0].id;
  });
  if (!result.ok) return failure(result.error, values);
  redirect(`/dashboard/brand/${result.value}?created=1`);
}

export async function deleteBrand(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const result = await attempt(t, "brand.delete", async (tx, userId) => (await tx.query("delete from public.brands where id = $1 and user_id = $2", [id, userId])).rowCount);
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- projects

export async function saveProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["title", "description", "projectType", "brandId"]);
  const parsed = projectSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const p = parsed.data;
  const cols = [p.title, p.description ?? null, p.projectType, p.brandId];

  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const result = await attempt(t, "project.update", async (tx, userId) =>
      (
        await tx.query("update public.projects set title=$1, description=$2, project_type=$3, brand_id=$4 where id = $5 and user_id = $6", [
          ...cols,
          id,
          userId,
        ])
      ).rowCount,
    );
    if (!result.ok) return failure(result.error, values);
    if (!result.value) return failure(t.actions.itemGone);
    refresh();
    return { status: "success", message: t.actions.projectUpdated };
  }
  const result = await attempt(t, "project.insert", async (tx) => {
    const r = await tx.query<{ id: string }>("insert into public.projects (title, description, project_type, brand_id) values ($1,$2,$3,$4) returning id", cols);
    return r.rows[0].id;
  });
  if (!result.ok) return failure(result.error, values);
  redirect(`/dashboard/projects/${result.value}`);
}

export async function setProjectArchived(id: string, archived: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const result = await attempt(t, "project.archive", async (tx, userId) =>
    (
      await tx.query("update public.projects set status = $1, archived_at = case when $1 = 'archived' then now() end where id = $2 and user_id = $3", [
        archived ? "archived" : "active",
        id,
        userId,
      ])
    ).rowCount,
  );
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteProject(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  // Assets and campaigns are kept (their project_id is set to null by the FK).
  const result = await attempt(t, "project.delete", async (tx, userId) => (await tx.query("delete from public.projects where id = $1 and user_id = $2", [id, userId])).rowCount);
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.itemGone };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- assets

async function updateAsset(t: Dictionary, context: string, sql: string, params: unknown[]): Promise<MutationResult> {
  const result = await attempt(t, context, async (tx, userId) => (await tx.query(sql, [...params, userId])).rowCount);
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function toggleFavorite(id: string, favorite: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  return updateAsset(t, "asset.favorite", "update public.generated_assets set is_favorite = $1 where id = $2 and user_id = $3", [favorite, id]);
}

export async function moveAssetToProject(id: string, projectId: string | null): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success || (projectId && !idSchema.safeParse(projectId).success)) return { ok: false, error: t.actions.invalidItem };
  // RLS `with check` rejects a project that belongs to someone else.
  return updateAsset(t, "asset.move", "update public.generated_assets set project_id = $1 where id = $2 and user_id = $3", [projectId, id]);
}

const assetEditSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(160),
  content: z.record(z.string(), z.unknown()).refine((v) => JSON.stringify(v).length < 150_000, "Content is too large."),
  searchText: z.string().max(50_000),
});

/** Save user edits to a generated asset (edited copy, renamed title). */
export async function updateAssetContent(input: z.input<typeof assetEditSchema>): Promise<MutationResult> {
  const { t } = await getActionT();
  const parsed = assetEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.actions.invalidContent };
  return updateAsset(
    t,
    "asset.update",
    "update public.generated_assets set title = $1, content = $2::jsonb, search_text = $3 where id = $4 and user_id = $5",
    [parsed.data.title, JSON.stringify(parsed.data.content), parsed.data.searchText, parsed.data.id],
  );
}

export async function deleteAsset(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  return updateAsset(t, "asset.delete", "delete from public.generated_assets where id = $1 and user_id = $2", [id]);
}

export async function deleteCampaign(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const result = await attempt(t, "campaign.delete", async (tx, userId) => (await tx.query("delete from public.campaigns where id = $1 and user_id = $2", [id, userId])).rowCount);
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.itemGone };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- prompt templates

export async function savePromptTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["title", "description", "category", "template", "language", "tags", "visibility"]);
  const parsed = promptTemplateSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const tpl = parsed.data;
  const variables = extractVariables(tpl.template);
  if (variables.length > 12) return failure(t.actions.tooManyVariables, values);
  const cols = [tpl.title, tpl.description ?? null, tpl.category, tpl.template, variables, tpl.language, tpl.tags, tpl.visibility];

  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const result = await attempt(t, "prompt.update", async (tx, userId) =>
      (
        await tx.query(
          `update public.prompt_templates set title=$1, description=$2, category=$3, template=$4, variables=$5, language=$6, tags=$7, visibility=$8
            where id = $9 and user_id = $10 and visibility in ('private', 'public')`,
          [...cols, id, userId],
        )
      ).rowCount,
    );
    if (!result.ok) return failure(result.error, values);
    if (!result.value) return failure(t.actions.ownTemplatesOnly);
  } else {
    const result = await attempt(t, "prompt.insert", (tx, userId) =>
      tx.query(
        `insert into public.prompt_templates (user_id, title, description, category, template, variables, language, tags, visibility)
         values ($9, $1, $2, $3, $4, $5, $6, $7, $8)`,
        [...cols, userId],
      ),
    );
    if (!result.ok) return failure(result.error, values);
  }
  refresh();
  return { status: "success", message: t.actions.templateSaved };
}

export async function deletePromptTemplate(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const result = await attempt(t, "prompt.delete", async (tx, userId) =>
    (await tx.query("delete from public.prompt_templates where id = $1 and user_id = $2 and visibility in ('private', 'public')", [id, userId])).rowCount,
  );
  if (!result.ok) return result;
  if (!result.value) return { ok: false, error: t.actions.ownTemplatesOnly };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- profile

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const values = textFields(formData, ["displayName", "username", "bio", "locale"]);
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const result = await attempt(t, "profile.update", (tx, userId) =>
    tx.query("update public.profiles set display_name = $1, username = $2, bio = $3, locale = $4 where id = $5", [
      parsed.data.displayName,
      parsed.data.username,
      parsed.data.bio ?? null,
      parsed.data.locale,
      userId,
    ]),
  );
  if (!result.ok) return failure(result.error, values);
  (await cookies()).set(LOCALE_COOKIE, parsed.data.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  refresh();
  return { status: "success", message: t.actions.profileSaved, values };
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import type { Dictionary } from "@/i18n";
import { getSessionUser, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { brandSchema, profileSchema, projectSchema, promptTemplateSchema } from "@/lib/validation/entities";
import { extractVariables } from "@/lib/prompts/template";
import { failure, invalid, textFields, type ActionState, type MutationResult } from "./types";

/*
 * Write-side actions. Each one re-authenticates (Server Actions are public HTTP
 * endpoints), validates with Zod, and writes through the user's RLS client so the
 * database enforces ownership even if a check here were missed.
 */

const idSchema = z.uuid();

function dbFailure(t: Dictionary, context: string, error: { code?: string; message?: string }): string {
  if (error.message?.includes("plan_limit_brands")) return t.actions.planLimitBrands;
  if (error.message?.includes("plan_limit_projects")) return t.actions.planLimitProjects;
  if (error.code === "42501") return t.actions.noPermission;
  console.error(`[action] ${context}`, error.code, error.message);
  return t.actions.saveFailed;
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
  await requireUser();
  const values = textFields(formData, BRAND_FIELDS);
  const parsed = brandSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const b = parsed.data;
  const row = {
    name: b.name,
    description: b.description ?? null,
    industry: b.industry ?? null,
    target_audience: b.targetAudience ?? null,
    tone_of_voice: b.toneOfVoice ?? null,
    brand_personality: b.brandPersonality ?? null,
    preferred_language: b.preferredLanguage,
    brand_colors: b.brandColors,
    typography: b.typography ?? null,
    preferred_phrases: b.preferredPhrases,
    forbidden_phrases: b.forbiddenPhrases,
    products: b.products ?? null,
    website_url: b.websiteUrl,
  };

  const supabase = await createClient();
  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const { data, error } = await supabase.from("brands").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure(t, "brand.update", error), values);
    if (!data) return failure(t.actions.itemGone);
    refresh();
    return { status: "success", message: t.actions.brandSaved, values };
  }

  const { data, error } = await supabase.from("brands").insert(row).select("id").single();
  if (error) return failure(dbFailure(t, "brand.insert", error), values);
  redirect(`/dashboard/brand/${data.id}?created=1`);
}

export async function deleteBrand(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { error, count } = await supabase.from("brands").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure(t, "brand.delete", error) };
  if (!count) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- projects

export async function saveProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  await requireUser();
  const values = textFields(formData, ["title", "description", "projectType", "brandId"]);
  const parsed = projectSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const p = parsed.data;
  const row = {
    title: p.title,
    description: p.description ?? null,
    project_type: p.projectType as "campaign" | "social" | "visual" | "brand" | "other",
    brand_id: p.brandId,
  };

  const supabase = await createClient();
  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const { data, error } = await supabase.from("projects").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure(t, "project.update", error), values);
    if (!data) return failure(t.actions.itemGone);
    refresh();
    return { status: "success", message: t.actions.projectUpdated };
  }
  const { data, error } = await supabase.from("projects").insert(row).select("id").single();
  if (error) return failure(dbFailure(t, "project.insert", error), values);
  redirect(`/dashboard/projects/${data.id}`);
}

export async function setProjectArchived(id: string, archived: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .update({ status: archived ? "archived" : "active", archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure(t, "project.archive", error) };
  if (!data) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteProject(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  // Assets and campaigns are kept (their project_id is set to null by the FK).
  const { error, count } = await supabase.from("projects").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure(t, "project.delete", error) };
  if (!count) return { ok: false, error: t.actions.itemGone };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- assets

export async function toggleFavorite(id: string, favorite: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("generated_assets")
    .update({ is_favorite: favorite })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure(t, "asset.favorite", error) };
  if (!data) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function moveAssetToProject(id: string, projectId: string | null): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success || (projectId && !idSchema.safeParse(projectId).success)) {
    return { ok: false, error: t.actions.invalidItem };
  }
  const supabase = await createClient();
  // RLS `with check` rejects a project that belongs to someone else.
  const { data, error } = await supabase
    .from("generated_assets")
    .update({ project_id: projectId })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure(t, "asset.move", error) };
  if (!data) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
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
  await requireUser();
  const parsed = assetEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.actions.invalidContent };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("generated_assets")
    .update({
      title: parsed.data.title,
      content: JSON.parse(JSON.stringify(parsed.data.content)),
      search_text: parsed.data.searchText,
    })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure(t, "asset.update", error) };
  if (!data) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteAsset(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { error, count } = await supabase.from("generated_assets").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure(t, "asset.delete", error) };
  if (!count) return { ok: false, error: t.actions.itemGone };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteCampaign(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { error, count } = await supabase.from("campaigns").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure(t, "campaign.delete", error) };
  if (!count) return { ok: false, error: t.actions.itemGone };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- prompt templates

export async function savePromptTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const user = await requireUser();
  const values = textFields(formData, ["title", "description", "category", "template", "language", "tags"]);
  const parsed = promptTemplateSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const tpl = parsed.data;
  const row = {
    title: tpl.title,
    description: tpl.description ?? null,
    category: tpl.category,
    template: tpl.template,
    variables: extractVariables(tpl.template),
    language: tpl.language,
    tags: tpl.tags,
  };
  if (row.variables.length > 12) return failure(t.actions.tooManyVariables, values);

  const supabase = await createClient();
  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure(t.actions.invalidItem);
    const { data, error } = await supabase.from("prompt_templates").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure(t, "prompt.update", error), values);
    if (!data) return failure(t.actions.ownTemplatesOnly);
  } else {
    const { error } = await supabase.from("prompt_templates").insert({ ...row, user_id: user.id, visibility: "private" });
    if (error) return failure(dbFailure(t, "prompt.insert", error), values);
  }
  refresh();
  return { status: "success", message: t.actions.templateSaved };
}

export async function deletePromptTemplate(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const supabase = await createClient();
  const { error, count } = await supabase.from("prompt_templates").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure(t, "prompt.delete", error) };
  if (!count) return { ok: false, error: t.actions.ownTemplatesOnly };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- profile & security

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getActionT();
  const user = await requireUser();
  const values = textFields(formData, ["displayName", "locale"]);
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values, t.actions.fixFields);
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, locale: parsed.data.locale })
    .eq("id", user.id);
  if (error) return failure(dbFailure(t, "profile.update", error), values);
  refresh();
  return { status: "success", message: t.actions.profileSaved, values };
}

export async function signOutEverywhere(): Promise<MutationResult> {
  const { t } = await getActionT();
  const user = await getSessionUser();
  if (!user) return { ok: false, error: t.actions.notSignedIn };
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) return { ok: false, error: t.actions.signOutFailed };
  redirect("/login");
}

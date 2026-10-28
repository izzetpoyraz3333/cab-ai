"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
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

function dbFailure(context: string, error: { code?: string; message?: string }): string {
  if (error.message?.includes("plan_limit_brands")) return "You've reached your plan's brand limit.";
  if (error.message?.includes("plan_limit_projects")) return "You've reached your plan's project limit.";
  if (error.code === "42501") return "You don't have permission to do that.";
  console.error(`[action] ${context}`, error.code, error.message);
  return "Something went wrong while saving. Please try again.";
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
  await requireUser();
  const values = textFields(formData, BRAND_FIELDS);
  const parsed = brandSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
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
    if (!idSchema.safeParse(id).success) return failure("Invalid brand.");
    const { data, error } = await supabase.from("brands").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure("brand.update", error), values);
    if (!data) return failure("That brand no longer exists.");
    refresh();
    return { status: "success", message: "Brand profile saved.", values };
  }

  const { data, error } = await supabase.from("brands").insert(row).select("id").single();
  if (error) return failure(dbFailure("brand.insert", error), values);
  redirect(`/dashboard/brand/${data.id}?created=1`);
}

export async function deleteBrand(id: string): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid brand." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("brands").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure("brand.delete", error) };
  if (!count) return { ok: false, error: "That brand no longer exists." };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- projects

export async function saveProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const values = textFields(formData, ["title", "description", "projectType", "brandId"]);
  const parsed = projectSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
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
    if (!idSchema.safeParse(id).success) return failure("Invalid project.");
    const { data, error } = await supabase.from("projects").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure("project.update", error), values);
    if (!data) return failure("That project no longer exists.");
    refresh();
    return { status: "success", message: "Project updated." };
  }
  const { data, error } = await supabase.from("projects").insert(row).select("id").single();
  if (error) return failure(dbFailure("project.insert", error), values);
  redirect(`/dashboard/projects/${data.id}`);
}

export async function setProjectArchived(id: string, archived: boolean): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid project." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .update({ status: archived ? "archived" : "active", archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure("project.archive", error) };
  if (!data) return { ok: false, error: "That project no longer exists." };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteProject(id: string): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid project." };
  const supabase = await createClient();
  // Assets and campaigns are kept (their project_id is set to null by the FK).
  const { error, count } = await supabase.from("projects").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure("project.delete", error) };
  if (!count) return { ok: false, error: "That project no longer exists." };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- assets

export async function toggleFavorite(id: string, favorite: boolean): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid item." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("generated_assets")
    .update({ is_favorite: favorite })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure("asset.favorite", error) };
  if (!data) return { ok: false, error: "That item no longer exists." };
  refresh();
  return { ok: true, data: undefined };
}

export async function moveAssetToProject(id: string, projectId: string | null): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success || (projectId && !idSchema.safeParse(projectId).success)) {
    return { ok: false, error: "Invalid item." };
  }
  const supabase = await createClient();
  // RLS `with check` rejects a project that belongs to someone else.
  const { data, error } = await supabase
    .from("generated_assets")
    .update({ project_id: projectId })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbFailure("asset.move", error) };
  if (!data) return { ok: false, error: "That item no longer exists." };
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
  await requireUser();
  const parsed = assetEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid content." };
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
  if (error) return { ok: false, error: dbFailure("asset.update", error) };
  if (!data) return { ok: false, error: "That item no longer exists." };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteAsset(id: string): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid item." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("generated_assets").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure("asset.delete", error) };
  if (!count) return { ok: false, error: "That item no longer exists." };
  refresh();
  return { ok: true, data: undefined };
}

export async function deleteCampaign(id: string): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid campaign." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("campaigns").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure("campaign.delete", error) };
  if (!count) return { ok: false, error: "That campaign no longer exists." };
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- prompt templates

export async function savePromptTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const values = textFields(formData, ["title", "description", "category", "template", "language", "tags"]);
  const parsed = promptTemplateSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  const t = parsed.data;
  const row = {
    title: t.title,
    description: t.description ?? null,
    category: t.category,
    template: t.template,
    variables: extractVariables(t.template),
    language: t.language,
    tags: t.tags,
  };
  if (row.variables.length > 12) return failure("Templates can use at most 12 variables.", values);

  const supabase = await createClient();
  const id = formData.get("id");
  if (typeof id === "string" && id) {
    if (!idSchema.safeParse(id).success) return failure("Invalid template.");
    const { data, error } = await supabase.from("prompt_templates").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return failure(dbFailure("prompt.update", error), values);
    if (!data) return failure("You can only edit your own templates.");
  } else {
    const { error } = await supabase.from("prompt_templates").insert({ ...row, user_id: user.id, visibility: "private" });
    if (error) return failure(dbFailure("prompt.insert", error), values);
  }
  refresh();
  return { status: "success", message: "Template saved." };
}

export async function deletePromptTemplate(id: string): Promise<MutationResult> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid template." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("prompt_templates").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: dbFailure("prompt.delete", error) };
  if (!count) return { ok: false, error: "You can only delete your own templates." };
  refresh();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- profile & security

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const values = textFields(formData, ["displayName", "locale"]);
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, locale: parsed.data.locale })
    .eq("id", user.id);
  if (error) return failure(dbFailure("profile.update", error), values);
  refresh();
  return { status: "success", message: "Profile saved.", values };
}

export async function signOutEverywhere(): Promise<MutationResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "You're not signed in." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) return { ok: false, error: "Couldn't sign out other sessions. Please try again." };
  redirect("/login");
}

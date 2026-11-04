"use server";

import { getActionT } from "@/i18n/server";
import { requireUser } from "@/lib/auth/session";
import { parseBrandHtml, type BrandSuggestion } from "@/lib/brand-import/parse";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { fetchPublicHtml, SafeFetchError } from "@/lib/security/safe-fetch";
import type { MutationResult } from "./types";

/**
 * Read a brand's public website and suggest values for the brand form (name, description,
 * language, colours, fonts). No AI and no credits: the page is fetched through the SSRF-safe
 * fetcher and parsed as text. Nothing is saved — the user reviews the suggestions first.
 */
export async function importBrandFromUrl(url: string): Promise<MutationResult<BrandSuggestion>> {
  const { t } = await getActionT();
  const user = await requireUser();
  if (typeof url !== "string" || url.length > 2000) return { ok: false, error: t.brandImport.invalidUrl };
  if (!(await hitRateLimit("brandImportPerUser", user.id))) return { ok: false, error: t.community.slowDown };
  try {
    const page = await fetchPublicHtml(url);
    const suggestion = parseBrandHtml(page.html, page.url);
    const found = [suggestion.name, suggestion.description, suggestion.language, suggestion.typography].filter(Boolean).length + suggestion.colors.length;
    if (found === 0) return { ok: false, error: t.brandImport.nothingFound };
    return { ok: true, data: suggestion };
  } catch (error) {
    if (error instanceof SafeFetchError) {
      const key = error.reason === "invalid_url" ? "invalidUrl" : error.reason === "blocked" ? "blocked" : error.reason === "not_html" ? "notHtml" : "unreachable";
      return { ok: false, error: t.brandImport[key] };
    }
    console.error("[brand-import]", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: t.brandImport.unreachable };
  }
}

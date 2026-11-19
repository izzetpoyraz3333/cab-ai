"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { withUser } from "@/lib/auth/session";
import { one, pgErrorCode, pgErrorMessage } from "@/lib/db";
import type { MutationResult } from "./types";

/* Shareable brand guide links. RLS on brand_guides checks the brand belongs to the user. */

const id = z.uuid();
export type BrandGuideState = { token: string; views: number } | null;

async function attempt<T>(fn: Parameters<typeof withUser<T>>[0]): Promise<MutationResult<T>> {
  const { t } = await getActionT();
  try {
    return { ok: true, data: await withUser(fn) };
  } catch (error) {
    unstable_rethrow(error);
    if (pgErrorCode(error) === "42501" || pgErrorMessage(error).includes("row-level security")) return { ok: false, error: t.actions.noPermission };
    console.error("[brand-guide]", pgErrorCode(error));
    return { ok: false, error: t.actions.saveFailed };
  }
}

const toState = (row: { token: string; view_count: number } | null): BrandGuideState => (row ? { token: row.token, views: row.view_count } : null);

export async function loadBrandGuide(brandId: string): Promise<MutationResult<BrandGuideState>> {
  const { t } = await getActionT();
  if (!id.safeParse(brandId).success) return { ok: false, error: t.actions.invalidItem };
  return attempt(async (tx) => toState(await one(tx, "select token, view_count from public.brand_guides where brand_id = $1", [brandId])));
}

export async function createBrandGuide(brandId: string): Promise<MutationResult<BrandGuideState>> {
  const { t } = await getActionT();
  if (!id.safeParse(brandId).success) return { ok: false, error: t.actions.invalidItem };
  return attempt(async (tx) =>
    toState(
      (await one(tx, "insert into public.brand_guides (brand_id) values ($1) on conflict (brand_id) do nothing returning token, view_count", [brandId])) ??
        (await one(tx, "select token, view_count from public.brand_guides where brand_id = $1", [brandId])),
    ),
  );
}

export async function revokeBrandGuide(brandId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!id.safeParse(brandId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await attempt(async (tx) => void (await tx.query("delete from public.brand_guides where brand_id = $1", [brandId])));
  return r.ok ? { ok: true, data: undefined } : r;
}

import "server-only";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DataError, PAGE_SIZE, paginated, rangeFor } from "./shared";

const usageSchema = z.object({
  plan_id: z.string(),
  plan_name: z.string(),
  monthly_credits: z.number(),
  used: z.coerce.number(),
  period_start: z.string(),
  period_end: z.string(),
});

export type UsageSummary = {
  planId: string;
  planName: string;
  limit: number;
  used: number;
  remaining: number;
  periodStart: string;
  periodEnd: string;
};

export async function getMyUsage(): Promise<UsageSummary | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_usage");
  if (error) throw new DataError("get_my_usage", error);
  const parsed = usageSchema.safeParse(data);
  if (!parsed.success) return null;
  const u = parsed.data;
  return {
    planId: u.plan_id,
    planName: u.plan_name,
    limit: u.monthly_credits,
    used: u.used,
    remaining: Math.max(0, u.monthly_credits - u.used),
    periodStart: u.period_start,
    periodEnd: u.period_end,
  };
}

export async function getFeatureCosts() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("ai_features").select("id, name, credit_cost, enabled").order("id");
  if (error) throw new DataError("ai_features", error);
  return data;
}

export async function getFeatureCost(feature: string) {
  const costs = await getFeatureCosts();
  return costs.find((c) => c.id === feature) ?? null;
}

export async function listMyJobs(page: number) {
  const user = await requireUser();
  const supabase = await createClient();
  const [from, to] = rangeFor(page);
  const { data, error, count } = await supabase
    .from("generation_jobs")
    .select("id, feature, provider, model, status, usage_units, error_code, output_asset_id, created_at, completed_at", {
      count: "exact",
    })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new DataError("generation_jobs", error);
  return paginated(data, count, page, PAGE_SIZE);
}

export async function getUsageBreakdown() {
  const user = await requireUser();
  const supabase = await createClient();
  const usage = await getMyUsage();
  const { data, error } = await supabase
    .from("usage_ledger")
    .select("units, metadata")
    .eq("user_id", user.id)
    .eq("period", usage?.periodStart ?? "")
    .limit(5000);
  if (error) throw new DataError("usage_ledger", error);

  const byFeature = new Map<string, number>();
  for (const row of data) {
    const meta = row.metadata;
    const feature =
      meta && typeof meta === "object" && !Array.isArray(meta) && typeof meta.feature === "string" ? meta.feature : "other";
    byFeature.set(feature, (byFeature.get(feature) ?? 0) + row.units);
  }
  return { usage, byFeature: [...byFeature.entries()].filter(([, units]) => units > 0) };
}

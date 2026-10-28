import "server-only";
import { z } from "zod";
import { withUser } from "@/lib/auth/session";
import { many } from "@/lib/db";
import { PAGE_SIZE, paginated, rangeFor } from "./shared";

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
  const raw = await withUser(async (tx) => (await tx.query<{ u: unknown }>("select public.get_my_usage() as u")).rows[0]?.u);
  const parsed = usageSchema.safeParse(raw);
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

export type FeatureCost = { id: string; name: string; credit_cost: number; enabled: boolean };

export async function getFeatureCosts(): Promise<FeatureCost[]> {
  return withUser((tx) => many<FeatureCost>(tx, "select id, name, credit_cost, enabled from public.ai_features order by id"));
}

export async function getFeatureCost(feature: string) {
  return (await getFeatureCosts()).find((c) => c.id === feature) ?? null;
}

export type JobRow = {
  id: string;
  feature: string;
  provider: string;
  model: string;
  status: "running" | "succeeded" | "failed";
  usage_units: number;
  error_code: string | null;
  output_asset_id: string | null;
  created_at: string;
  completed_at: string | null;
};

export async function listMyJobs(page: number) {
  const [from] = rangeFor(page);
  return withUser(async (tx, user) => {
    const [items, total] = await Promise.all([
      many<JobRow>(
        tx,
        `select id, feature, provider, model, status, usage_units, error_code, output_asset_id, created_at, completed_at
           from public.generation_jobs where user_id = $1 order by created_at desc limit $2 offset $3`,
        [user.id, PAGE_SIZE, from],
      ),
      tx.query<{ n: number }>("select count(*)::int as n from public.generation_jobs where user_id = $1", [user.id]),
    ]);
    return paginated(items, total.rows[0]?.n ?? 0, page);
  });
}

export async function getUsageBreakdown() {
  const usage = await getMyUsage();
  const rows = await withUser((tx, user) =>
    many<{ feature: string; units: number }>(
      tx,
      `select coalesce(metadata ->> 'feature', 'other') as feature, sum(units)::int as units
         from public.usage_ledger where user_id = $1 and period = public.current_usage_period()
        group by 1 having sum(units) > 0`,
      [user.id],
    ),
  );
  return { usage, byFeature: rows.map((r) => [r.feature, r.units] as [string, number]) };
}

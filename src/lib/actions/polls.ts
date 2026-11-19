"use server";

import { createHmac } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { withUser } from "@/lib/auth/session";
import { asAnon, many, one, pgErrorCode, pgErrorMessage } from "@/lib/db";
import { getAppSecret } from "@/lib/env/server";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { clientIp, userAgent } from "@/lib/security/request";
import type { MutationResult } from "./types";

/*
 * Headline polls. Owners create and manage them under RLS; voters (no account) vote through the
 * link token via poll_vote(), identified only by an HMAC of network + browser + poll — enough to
 * stop casual double voting without storing who voted.
 */

const uuid = z.uuid();
/** Live counts come from the public results endpoint, like every voter sees them. */
export type PollSummary = { id: string; token: string; question: string; options: string[]; closed: boolean };

const createSchema = z.object({
  assetId: z.uuid(),
  question: z.string().trim().min(1).max(200),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(8),
});

async function owner<T>(fn: Parameters<typeof withUser<T>>[0]): Promise<MutationResult<T>> {
  const { t } = await getActionT();
  try {
    return { ok: true, data: await withUser(fn) };
  } catch (error) {
    unstable_rethrow(error);
    if (pgErrorMessage(error).includes("poll_limit")) return { ok: false, error: t.polls.limit };
    if (pgErrorCode(error) === "42501" || pgErrorMessage(error).includes("row-level security")) return { ok: false, error: t.actions.noPermission };
    console.error("[polls]", pgErrorCode(error));
    return { ok: false, error: t.actions.saveFailed };
  }
}

const SUMMARY = "select p.id, p.token, p.question, p.options, p.closed_at is not null as closed";

export async function listPollsForAsset(assetId: string): Promise<MutationResult<PollSummary[]>> {
  const { t } = await getActionT();
  if (!uuid.safeParse(assetId).success) return { ok: false, error: t.actions.invalidItem };
  return owner((tx) => many<PollSummary>(tx, `${SUMMARY} from public.polls p where p.asset_id = $1 order by p.created_at desc`, [assetId]));
}

export async function createPoll(input: z.input<typeof createSchema>): Promise<MutationResult<PollSummary>> {
  const { t } = await getActionT();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.polls.invalid };
  const options = [...new Set(parsed.data.options)];
  if (options.length < 2) return { ok: false, error: t.polls.invalid };
  return owner(async (tx) => {
    const row = await one<PollSummary>(
      tx,
      `insert into public.polls (asset_id, question, options) values ($1, $2, $3)
       returning id, token, question, options, closed_at is not null as closed`,
      [parsed.data.assetId, parsed.data.question, options],
    );
    if (!row) throw new Error("insert failed");
    return row;
  });
}

export async function setPollClosed(id: string, closed: boolean): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!uuid.safeParse(id).success || typeof closed !== "boolean") return { ok: false, error: t.actions.invalidItem };
  const r = await owner(async (tx) => void (await tx.query("update public.polls set closed_at = case when $2 then now() else null end where id = $1", [id, closed])));
  return r.ok ? { ok: true, data: undefined } : r;
}

export async function deletePoll(id: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!uuid.safeParse(id).success) return { ok: false, error: t.actions.invalidItem };
  const r = await owner(async (tx) => void (await tx.query("delete from public.polls where id = $1", [id])));
  return r.ok ? { ok: true, data: undefined } : r;
}

/** Cast or change a vote through the link. */
export async function votePoll(input: { token: string; option: number }): Promise<MutationResult> {
  const { t } = await getActionT();
  if (typeof input?.token !== "string" || !/^[0-9a-f]{32}$/.test(input.token) || !Number.isInteger(input.option)) return { ok: false, error: t.polls.invalid };
  const [ip, ua] = await Promise.all([clientIp(), userAgent()]);
  if (!(await hitRateLimit("pollVotePerIp", ip))) return { ok: false, error: t.community.slowDown };
  const voter = createHmac("sha256", getAppSecret()).update(`poll-voter:${input.token}:${ip}:${ua}`).digest("hex");
  const row = await asAnon((tx) => one<{ ok: boolean }>(tx, "select public.poll_vote($1, $2, $3) as ok", [input.token, input.option, voter]));
  return row?.ok ? { ok: true, data: undefined } : { ok: false, error: t.polls.closed };
}

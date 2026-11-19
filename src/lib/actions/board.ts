"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { withUser } from "@/lib/auth/session";
import { pgErrorCode } from "@/lib/db";
import type { MutationResult } from "./types";

const input = z.object({ id: z.uuid(), stage: z.enum(["draft", "review", "approved", "published"]) });

/** Move a campaign to another column of the workflow board (only the owner's, by RLS). */
export async function setCampaignStage(raw: z.input<typeof input>): Promise<MutationResult> {
  const { t } = await getActionT();
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: t.actions.invalidItem };
  try {
    const changed = await withUser(async (tx) =>
      (await tx.query("update public.campaigns set workflow_stage = $1 where id = $2", [parsed.data.stage, parsed.data.id])).rowCount,
    );
    return changed ? { ok: true, data: undefined } : { ok: false, error: t.actions.invalidItem };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[board]", pgErrorCode(error));
    return { ok: false, error: t.actions.saveFailed };
  }
}

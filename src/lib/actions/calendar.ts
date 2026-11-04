"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActionT } from "@/i18n/server";
import { withUser } from "@/lib/auth/session";
import { one, pgErrorMessage } from "@/lib/db";
import type { MutationResult } from "./types";

const entrySchema = z.object({
  scheduledOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  platform: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : null)),
  status: z.enum(["planned", "ready", "published"]).default("planned"),
  assetId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => (v ? v : null)),
});
const id = z.uuid();

async function write<T>(fn: Parameters<typeof withUser<T>>[0]): Promise<{ ok: true; value: T } | { ok: false; message: string }> {
  try {
    return { ok: true, value: await withUser(fn) };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: pgErrorMessage(error) };
  }
}

export async function saveCalendarEntry(entryId: string | null, input: z.input<typeof entrySchema>): Promise<MutationResult<{ id: string }>> {
  const { t } = await getActionT();
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success || (entryId !== null && !id.safeParse(entryId).success)) return { ok: false, error: t.calendar.invalid };
  const e = parsed.data;
  const cols = [e.scheduledOn, e.platform, e.title, e.notes, e.status, e.assetId];
  const r = await write((tx, user) =>
    entryId
      ? one<{ id: string }>(
          tx,
          `update public.calendar_entries set scheduled_on = $1, platform = $2, title = $3, notes = $4, status = $5, asset_id = $6
            where id = $7 and user_id = $8 returning id`,
          [...cols, entryId, user.id],
        )
      : one<{ id: string }>(
          tx,
          "insert into public.calendar_entries (scheduled_on, platform, title, notes, status, asset_id) values ($1, $2, $3, $4, $5, $6) returning id",
          cols,
        ),
  );
  if (!r.ok) {
    if (r.message.includes("calendar_limit")) return { ok: false, error: t.calendar.limit };
    if (/check|row-level/.test(r.message)) return { ok: false, error: t.calendar.invalid };
    console.error("[calendar]", r.message);
    return { ok: false, error: t.actions.saveFailed };
  }
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: r.value };
}

export async function deleteCalendarEntry(entryId: string): Promise<MutationResult> {
  const { t } = await getActionT();
  if (!id.safeParse(entryId).success) return { ok: false, error: t.actions.invalidItem };
  const r = await write(async (tx, user) => (await tx.query("delete from public.calendar_entries where id = $1 and user_id = $2", [entryId, user.id])).rowCount);
  if (!r.ok) return { ok: false, error: t.actions.saveFailed };
  if (!r.value) return { ok: false, error: t.community.notAvailable };
  refresh();
  return { ok: true, data: undefined };
}

import "server-only";
import { connection } from "next/server";
import { asAnon, one } from "@/lib/db";

export type PublicPoll = { question: string; options: string[]; counts: number[]; closed: boolean; author: string | null };

/** A poll and its live counts, for anyone holding the link. */
export async function getPublicPoll(token: string): Promise<PublicPoll | null> {
  // Counts views / reads live data: always at request time, never prerendered.
  await connection();
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const row = await asAnon((tx) => one<{ p: PublicPoll | null }>(tx, "select public.poll_public($1) as p", [token]));
  return row?.p ?? null;
}

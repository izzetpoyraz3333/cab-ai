import { NextResponse } from "next/server";
import { getPublicPoll } from "@/lib/data/polls";

/** Live poll results (polled by the vote page and the owner's dialog). Counts only, no voters. */
export async function GET(_request: Request, ctx: RouteContext<"/api/poll/[token]">) {
  const { token } = await ctx.params;
  const poll = await getPublicPoll(token);
  if (!poll) return NextResponse.json({ ok: false }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ok: true, ...poll }, { headers: { "Cache-Control": "no-store" } });
}

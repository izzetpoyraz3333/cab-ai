import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getPublicStatus } from "@/lib/data/status";

/** Liveness/readiness for uptime monitors: 200 when the database answers, 503 otherwise. */
export async function GET() {
  await connection();
  const s = await getPublicStatus();
  return NextResponse.json(
    { ok: s.database.up, database: s.database, ai: s.ai, email: s.email, checkedAt: s.checkedAt },
    { status: s.database.up ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}

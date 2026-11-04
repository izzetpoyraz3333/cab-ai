import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/*
 * The real app driver in embedded mode (PGlite in a temporary DATA_DIR), not the test harness:
 * a nested transaction must fail at once instead of deadlocking the single connection.
 */
const dir = mkdtempSync(join(tmpdir(), "vyra-driver-"));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { asService, asAnon } = await import("@/lib/db");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("embedded driver", () => {
  it("runs sequential transactions", async () => {
    expect(await asService(async (tx) => (await tx.query<{ n: number }>("select 1 as n")).rows[0].n)).toBe(1);
    expect(await asAnon(async (tx) => (await tx.query<{ r: string }>("select current_user as r")).rows[0].r)).toBe("anon");
  }, 60_000);

  it("refuses a nested transaction instead of deadlocking", async () => {
    const started = Date.now();
    await expect(asService(() => asService((tx) => tx.query("select 1")))).rejects.toThrow(/Nested database transaction/);
    expect(Date.now() - started).toBeLessThan(5_000);
    // The connection is still usable afterwards.
    expect(await asService(async (tx) => (await tx.query<{ n: number }>("select 2 as n")).rows[0].n)).toBe(2);
  });

  it("allows parallel queries inside one transaction", async () => {
    const rows = await asService((tx) => Promise.all([tx.query("select 1"), tx.query("select 2")]));
    expect(rows).toHaveLength(2);
  });
});

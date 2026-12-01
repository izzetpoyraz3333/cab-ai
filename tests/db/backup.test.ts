import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/* The backup and restore scripts, end to end on a throwaway data directory. */

const dir = mkdtempSync(join(tmpdir(), "cab-backup-"));
const env = { ...process.env, DATA_DIR: dir, DATABASE_URL: "" };
const run = (script: string, ...args: string[]) => execFileSync(process.execPath, [join("scripts", script), ...args], { env, encoding: "utf8" });
const sql = async (query: string) => {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(join(dir, "pglite"));
  try {
    return (await db.query<{ n: number }>(query)).rows;
  } finally {
    await db.close();
  }
};

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("db:backup / db:restore", () => {
  it("restores exactly what was backed up and keeps the replaced data aside", async () => {
    run("migrate.mjs");
    await sql("insert into auth.users (email) values ('kept@example.com')");
    mkdirSync(join(dir, "uploads", "avatars"), { recursive: true });
    writeFileSync(join(dir, "uploads", "avatars", "0123456789abcdef0123456789abcdef.webp"), "photo");

    expect(run("backup.mjs")).toMatch(/Backup written to/);
    const backups = readdirSync(join(dir, "backups"));
    expect(backups).toHaveLength(1);
    const folder = join(dir, "backups", backups[0]);
    const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
    expect(manifest.counts.users).toBe(1);
    expect(manifest.migrations.length).toBeGreaterThan(5);

    // Something goes wrong after the backup…
    await sql("delete from auth.users");
    rmSync(join(dir, "uploads"), { recursive: true });
    expect((await sql("select count(*)::int as n from auth.users"))[0].n).toBe(0);

    expect(run("restore.mjs", folder)).toMatch(/Restored backup/);
    expect((await sql("select count(*)::int as n from auth.users where email = 'kept@example.com'"))[0].n).toBe(1);
    expect(readFileSync(join(dir, "uploads", "avatars", "0123456789abcdef0123456789abcdef.webp"), "utf8")).toBe("photo");
    // The state that was replaced is kept, not deleted.
    expect(readdirSync(dir).some((d) => d.startsWith("pre-restore-"))).toBe(true);
  }, 120_000);

  it("refuses folders that aren't Cab Ai backups", () => {
    expect(() => run("restore.mjs", dir)).toThrow();
    expect(existsSync(join(dir, "pglite"))).toBe(true);
  });
});

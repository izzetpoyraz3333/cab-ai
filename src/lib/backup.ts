import "server-only";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { asService, dumpEmbeddedDatabase } from "@/lib/db";
import { getServerEnv } from "@/lib/env/server";

/*
 * Online backup of the embedded database and uploads, for hosting without a shell: the app
 * dumps its own data directory while it keeps serving. Same folder layout as `npm run db:backup`
 * (DATA_DIR/backups/<UTC time>/database.tar.gz + uploads/ + manifest.json), so either restore
 * path works. Keeps the newest BACKUP_KEEP backups.
 */

const STAMP = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;

export async function createOnlineBackup(): Promise<{ name: string; bytes: number; kept: number } | null> {
  const env = getServerEnv();
  const dump = await dumpEmbeddedDatabase();
  if (!dump) return null; // external PostgreSQL: use pg_dump
  const dataDir = resolve(env.DATA_DIR);
  const name = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  const target = join(dataDir, "backups", name);
  mkdirSync(target, { recursive: true });
  const bytes = Buffer.from(await dump.arrayBuffer());
  writeFileSync(join(target, "database.tar.gz"), bytes);
  const uploads = join(dataDir, "uploads");
  if (existsSync(uploads)) cpSync(uploads, join(target, "uploads"), { recursive: true });
  const facts = await asService(async (tx) => ({
    counts: (
      await tx.query<Record<string, number>>(
        `select (select count(*) from auth.users)::int as users, (select count(*) from public.generated_assets)::int as assets,
                (select count(*) from public.community_posts)::int as posts`,
      )
    ).rows[0],
    migrations: (await tx.query<{ name: string }>("select name from public.schema_migrations order by name")).rows.map((r) => r.name),
  }));
  writeFileSync(join(target, "manifest.json"), JSON.stringify({ format: "vyra-backup/1", createdAt: new Date().toISOString(), via: "online", ...facts }, null, 2));

  const all = readdirSync(join(dataDir, "backups")).filter((d) => STAMP.test(d)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - env.BACKUP_KEEP))) rmSync(join(dataDir, "backups", old), { recursive: true, force: true });
  return { name, bytes: bytes.length, kept: Math.min(all.length, env.BACKUP_KEEP) };
}

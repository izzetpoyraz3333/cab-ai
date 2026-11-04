// @ts-check
/**
 * Back up the embedded database and uploaded files.  Usage: npm run db:backup
 *
 * Writes DATA_DIR/backups/<UTC timestamp>/ with:
 *   database.tar.gz  — a PGlite data-directory dump
 *   uploads/         — profile photos and brand logos
 *   manifest.json    — when, which migrations, row counts (for a quick sanity check)
 *
 * Stop the app first (the embedded database is single-process). For an external PostgreSQL
 * (DATABASE_URL), use pg_dump instead — see docs/SECURITY.md.
 */
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set: back up PostgreSQL with pg_dump, e.g.\n  pg_dump --format=custom --file=vyra.dump \"$DATABASE_URL\"\nand copy DATA_DIR/uploads alongside it.");
  process.exit(2);
}

const dataDir = resolve(process.env.DATA_DIR || ".data");
const dbDir = join(dataDir, "pglite");
if (!existsSync(join(dbDir, "PG_VERSION"))) {
  console.error(`No embedded database found at ${dbDir}.`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
const target = join(dataDir, "backups", stamp);
mkdirSync(target, { recursive: true });

const { PGlite } = await import("@electric-sql/pglite");
const db = new PGlite(dbDir);
try {
  await db.waitReady;
  const counts = (
    await db.query(`select (select count(*) from auth.users)::int as users, (select count(*) from public.generated_assets)::int as assets,
                           (select count(*) from public.community_posts)::int as posts`)
  ).rows[0];
  const migrations = (await db.query("select name from public.schema_migrations order by name")).rows.map((r) => /** @type {{name: string}} */ (r).name);
  const dump = await db.dumpDataDir("gzip");
  writeFileSync(join(target, "database.tar.gz"), Buffer.from(await dump.arrayBuffer()));
  const uploads = join(dataDir, "uploads");
  if (existsSync(uploads)) cpSync(uploads, join(target, "uploads"), { recursive: true });
  writeFileSync(join(target, "manifest.json"), JSON.stringify({ format: "vyra-backup/1", createdAt: new Date().toISOString(), counts, migrations }, null, 2));
  console.log(`Backup written to ${target}`);
  console.log(`  ${JSON.stringify(counts)}`);
} catch (error) {
  console.error("Backup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.close();
}

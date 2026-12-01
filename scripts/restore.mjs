// @ts-check
/**
 * Restore a backup made by `npm run db:backup`.  Usage: npm run db:restore -- <backup folder>
 *
 * Nothing is deleted: the current database and uploads are moved to
 * DATA_DIR/pre-restore-<timestamp>/ first, so a restore can itself be undone.
 * Stop the app before restoring.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set: restore PostgreSQL with pg_restore, e.g.\n  pg_restore --clean --if-exists --dbname=\"$DATABASE_URL\" cab.dump");
  process.exit(2);
}

const source = process.argv[2] ? resolve(process.argv[2]) : "";
if (!source || !existsSync(join(source, "database.tar.gz")) || !existsSync(join(source, "manifest.json"))) {
  console.error("Usage: npm run db:restore -- <backup folder containing database.tar.gz and manifest.json>");
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(source, "manifest.json"), "utf8"));
if (manifest.format !== "cab-backup/1") {
  console.error("Not a Cab Ai backup (unknown manifest format).");
  process.exit(1);
}

const dataDir = resolve(process.env.DATA_DIR || ".data");
const dbDir = join(dataDir, "pglite");
const uploads = join(dataDir, "uploads");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
const aside = join(dataDir, `pre-restore-${stamp}`);

if (existsSync(dbDir) || existsSync(uploads)) {
  mkdirSync(aside, { recursive: true });
  if (existsSync(dbDir)) renameSync(dbDir, join(aside, "pglite"));
  if (existsSync(uploads)) renameSync(uploads, join(aside, "uploads"));
  console.log(`Current data moved to ${aside}`);
}

const { PGlite } = await import("@electric-sql/pglite");
mkdirSync(dbDir, { recursive: true });
const archive = new Blob([readFileSync(join(source, "database.tar.gz"))]);
const db = new PGlite(dbDir, { loadDataDir: archive });
try {
  await db.waitReady;
  const counts = (
    await db.query(`select (select count(*) from auth.users)::int as users, (select count(*) from public.generated_assets)::int as assets,
                           (select count(*) from public.community_posts)::int as posts`)
  ).rows[0];
  if (JSON.stringify(counts) !== JSON.stringify(manifest.counts)) throw new Error(`row counts differ from the manifest: ${JSON.stringify(counts)} vs ${JSON.stringify(manifest.counts)}`);
  if (existsSync(join(source, "uploads"))) cpSync(join(source, "uploads"), uploads, { recursive: true });
  console.log(`Restored backup from ${manifest.createdAt}: ${JSON.stringify(counts)}`);
} catch (error) {
  console.error("Restore failed:", error instanceof Error ? error.message : error);
  console.error(`Your previous data is untouched in ${aside}`);
  process.exitCode = 1;
} finally {
  await db.close();
}

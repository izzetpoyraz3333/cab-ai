// @ts-check
/** Apply pending migrations from database/migrations. Usage: npm run db:migrate */
import { loadMigrations, migrate } from "../src/lib/db/migrator.mjs";
import { connect, MIGRATIONS_DIR } from "./db-client.mjs";

const db = await connect();
try {
  const applied = await migrate(db, loadMigrations(MIGRATIONS_DIR), { lock: !db.embedded, log: (m) => console.log(m) });
  console.log(applied.length ? `Applied ${applied.length} migration(s).` : "Database is up to date.");
} catch (error) {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.close();
}

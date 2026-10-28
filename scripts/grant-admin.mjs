// @ts-check
/**
 * Grant the administrator role to an existing account — the only way to create the first
 * admin (the panel can't promote anyone until one exists). The account must already be
 * registered; on its next visit to /admin it is asked to set up two-factor authentication.
 *
 * Usage: npm run admin:grant -- someone@example.com
 */
import { loadMigrations, migrate } from "../src/lib/db/migrator.mjs";
import { connect, MIGRATIONS_DIR } from "./db-client.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:grant -- <email>");
  process.exit(1);
}

const db = await connect();
try {
  await migrate(db, loadMigrations(MIGRATIONS_DIR), { lock: !db.embedded });
  const { rows } = await db.query("select id from auth.users where email = $1", [email]);
  if (!rows[0]) {
    console.error(`No account with that email. Register at /register first, then run this again.`);
    process.exitCode = 1;
  } else {
    const id = rows[0].id;
    await db.exec("begin");
    try {
      const r = await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin') on conflict do nothing returning user_id", [id]);
      if (r.rows.length) {
        await db.query(
          "insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details) values (null, 'user.role_granted', 'user', $1, $2::jsonb)",
          [id, JSON.stringify({ role: "admin", via: "cli" })],
        );
      }
      await db.exec("commit");
      console.log(r.rows.length ? `Granted admin to ${email}.` : `${email} is already an admin.`);
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }
} catch (error) {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.close();
}

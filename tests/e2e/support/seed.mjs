// @ts-check
/**
 * E2E database seed. Runs before the test server starts (the embedded database is single-
 * process): applies the real migrations to a fresh DATA_DIR and creates confirmed accounts.
 * Test-only — never point DATA_DIR at a real database.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { loadMigrations, migrate } from "../../../src/lib/db/migrator.mjs";
import { E2E_USERS, SEED_ASSETS, SEED_CAMPAIGN_VERSIONS } from "./users.mjs";

const dataDir = resolve(process.env.DATA_DIR || ".data/e2e");
if (!dataDir.includes(`${join(".data", "e2e")}`)) throw new Error(`Refusing to seed outside .data/e2e: ${dataDir}`);
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(join(dataDir, "pglite"), { recursive: true });

/** Same format as src/lib/security/crypto.ts hashPassword. */
function hashPassword(password) {
  const N = 32768, r = 8, p = 1;
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize("NFKC"), salt, 64, { N, r, p, maxmem: 128 * N * r * 2 });
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

const db = new PGlite(join(dataDir, "pglite"));
await db.waitReady;
await migrate({ query: (s, p) => db.query(s, p), exec: (s) => db.exec(s) }, loadMigrations(resolve("database", "migrations")), { lock: false });

for (const u of Object.values(E2E_USERS)) {
  const { rows } = await db.query(
    `insert into auth.users (email, password_hash, email_verified_at, raw_user_meta_data) values ($1, $2, now(), $3::jsonb) returning id`,
    [u.email, hashPassword(u.password), JSON.stringify({ display_name: u.name, locale: "en" })],
  );
  const id = /** @type {{ id: string }} */ (rows[0]).id;
  await db.query(`update public.profiles set plan_id = $1 where id = $2`, [u.plan, id]);
  if (u.admin) await db.query(`insert into public.user_roles (user_id, role) values ($1, 'admin')`, [id]);
  for (const asset of u.assets ?? []) {
    await db.query(
      `insert into public.generated_assets (user_id, asset_type, title, content, search_text) values ($1, $2, $3, $4::jsonb, $3)`,
      [id, asset.type, asset.title, JSON.stringify(asset.content)],
    );
  }
}
// Alice also has one campaign with two generated versions (older first).
{
  const alice = /** @type {{ id: string }} */ ((await db.query(`select id from auth.users where email = $1`, [E2E_USERS.a.email])).rows[0]).id;
  const campaignId = /** @type {{ id: string }} */ (
    (
      await db.query(
        `insert into public.campaigns (user_id, title, objective, platform, input_data) values ($1, $2, 'launch', 'instagram', '{}'::jsonb) returning id`,
        [alice, SEED_ASSETS.versionedCampaign],
      )
    ).rows[0]
  ).id;
  // A complete brand profile (for the brand guide test).
  await db.query(
    `insert into public.brands (user_id, name, industry, description, tone_of_voice, brand_colors, typography, preferred_phrases, forbidden_phrases)
     values ($1, $2, 'Coffee', 'Cold brew for people who work from cafés.', 'Warm and upbeat', '{#c2410c,#14532d}', 'Playfair Display, Inter', '{small wins}', '{cheap}')`,
    [alice, SEED_ASSETS.brand],
  );
  for (const [i, content] of SEED_CAMPAIGN_VERSIONS.entries()) {
    await db.query(
      `insert into public.generated_assets (user_id, asset_type, title, content, search_text, campaign_id, created_at) values ($1, 'campaign', $2, $3::jsonb, $2, $4, now() - make_interval(mins => $5))`,
      [alice, `${SEED_ASSETS.versionedCampaign} v${i + 1}`, JSON.stringify(content), campaignId, 10 - i],
    );
  }
}
await db.close();
console.log(`[e2e] seeded ${Object.keys(E2E_USERS).length} accounts in ${dataDir}`);

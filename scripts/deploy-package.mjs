// @ts-check
/**
 * Build a ready-to-upload bundle for a Node hosting panel without SSH (cPanel / Plesk).
 * Usage: npm run deploy:package      (after `npm run deploy:init` and editing .env.production)
 *
 * Output: deploy/vyra-ai/ and deploy/vyra-ai-<time>.zip, containing
 *   app.js                 startup file for the panel (loads .env.production, starts server.js)
 *   server.js, .next/      the standalone Next.js server and build
 *   node_modules/          only what the server needs, plus sharp's Linux x64 binaries
 *   public/, database/     static files and SQL migrations (applied automatically on boot)
 *   .env.production        your production settings (secrets — keep the zip private)
 *   KURULUM.md             step-by-step setup guide
 *
 * Steps: preflight (never prints values) → standalone build → assemble → Linux binaries →
 * verify the database engine files → local smoke test (/api/health) → zip.
 */
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = process.cwd();
const OUT = join(ROOT, "deploy");
const APP = join(OUT, "vyra-ai");
const isWin = process.platform === "win32";
// Windows ships bsdtar (handles C:\ paths and writes .zip); a GNU tar from Git Bash would not.
const winTar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const TAR = isWin && existsSync(winTar) ? winTar : "tar";
// Settings file to bundle (override for testing the packager without touching your real one).
const ENV_FILE = process.env.DEPLOY_ENV_FILE || ".env.production";

const step = (n, msg) => console.log(`\n[${n}/7] ${msg}`);
const fail = (msg) => {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};

function readEnv(file) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

// ---------------------------------------------------------------- 1. preflight
step(1, "Checking .env.production (values are never printed)");
if (!existsSync(ENV_FILE)) fail(`No ${ENV_FILE}. Run "npm run deploy:init" first.`);
const env = readEnv(ENV_FILE);
const errors = [];
const warnings = [];
const site = env.NEXT_PUBLIC_SITE_URL ?? "";
if (!/^https:\/\/[^/\s]+\.[^/\s]+$/.test(site.replace(/\/$/, "")) || site.includes("ALAN-ADINIZ")) errors.push("NEXT_PUBLIC_SITE_URL must be your https:// domain (no path)");
if (!env.DATA_DIR || env.DATA_DIR.includes("CPANEL-KULLANICI") || !env.DATA_DIR.startsWith("/")) errors.push("DATA_DIR must be an absolute server path outside public_html, e.g. /home/<user>/vyra-data");
if (/public_html/.test(env.DATA_DIR ?? "")) errors.push("DATA_DIR must not be inside public_html (it would be downloadable)");
if ((env.APP_SECRET ?? "").length < 32) errors.push("APP_SECRET must be at least 32 characters");
if ((env.CRON_SECRET ?? "").length < 24) errors.push("CRON_SECRET must be at least 24 characters (needed for backups)");
if (env.DATABASE_URL) warnings.push("DATABASE_URL is set: the embedded database and online backups are not used");
if (!env.SMTP_URL) warnings.push("SMTP_URL is empty: sign-up codes and resets will NOT be emailed");
if (!env.GEMINI_API_KEY) warnings.push("GEMINI_API_KEY is empty: AI features will be off");
if (Boolean(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) !== Boolean(env.TURNSTILE_SECRET_KEY)) errors.push("Set both Turnstile keys or neither");
if (!env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) warnings.push("Turnstile is off: public forms rely on rate limits only");
for (const k of ["NEXT_PUBLIC_SITE_URL", "DATA_DIR", "APP_SECRET", "CRON_SECRET", "SMTP_URL", "MAIL_FROM", "GEMINI_API_KEY", "INITIAL_ADMIN_EMAIL", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]) {
  console.log(`  ${env[k] ? "✓" : "·"} ${k}`);
}
for (const w of warnings) console.log(`  ! ${w}`);
if (errors.length) fail(`Fix .env.production:\n  - ${errors.join("\n  - ")}`);

// ---------------------------------------------------------------- 2. build
step(2, "Building the standalone server (a few minutes)");
const buildEnv = {
  ...process.env,
  NEXT_OUTPUT: "standalone",
  NODE_ENV: "production",
  // Values baked into the browser bundle come from .env.production, never from .env.local.
  NEXT_PUBLIC_SITE_URL: site.replace(/\/$/, ""),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
};
const build = spawnSync(isWin ? "npx.cmd" : "npx", ["next", "build"], { stdio: "inherit", env: buildEnv, shell: isWin });
if (build.status !== 0) fail("next build failed (see above).");
const standalone = join(ROOT, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) fail("Standalone output not found (.next/standalone/server.js).");

// ---------------------------------------------------------------- 3. assemble
step(3, "Assembling deploy/vyra-ai");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
cpSync(standalone, APP, { recursive: true });
cpSync(join(ROOT, ".next", "static"), join(APP, ".next", "static"), { recursive: true });
cpSync(join(ROOT, "public"), join(APP, "public"), { recursive: true });
cpSync(join(ROOT, "database", "migrations"), join(APP, "database", "migrations"), { recursive: true });
// Nothing local may travel: dev env files, local databases, test output.
for (const name of readdirSync(APP)) if (/^\.env/.test(name)) rmSync(join(APP, name), { force: true });
for (const dir of [".data", "test-results", "playwright-report", "deploy"]) rmSync(join(APP, dir), { recursive: true, force: true });
cpSync(resolve(ENV_FILE), join(APP, ".env.production"));
cpSync(join(ROOT, "scripts", "deploy", "app.js"), join(APP, "app.js"));
cpSync(join(ROOT, "scripts", "deploy", "KURULUM.md"), join(APP, "KURULUM.md"));

// ---------------------------------------------------------------- 4. Linux binaries for sharp
step(4, "Adding sharp's Linux x64 binaries (image uploads)");
const sharpPkg = JSON.parse(readFileSync(join(ROOT, "node_modules", "sharp", "package.json"), "utf8"));
const want = ["@img/sharp-linux-x64", "@img/sharp-libvips-linux-x64"];
const tmp = mkdtempSync(join(tmpdir(), "vyra-sharp-"));
for (const name of want) {
  const version = sharpPkg.optionalDependencies?.[name];
  if (!version) fail(`sharp ${sharpPkg.version} does not list ${name}`);
  const pack = spawnSync(isWin ? "npm.cmd" : "npm", ["pack", `${name}@${version}`, "--pack-destination", `"${tmp}"`, "--silent"], { encoding: "utf8", shell: isWin });
  if (pack.status !== 0) fail(`npm pack ${name}@${version} failed (internet needed): ${pack.stderr}`);
  const tgz = join(tmp, pack.stdout.trim().split(/\r?\n/).pop() ?? "");
  const unpack = join(tmp, name.replace("/", "_"));
  mkdirSync(unpack, { recursive: true });
  const tar = spawnSync(TAR, ["-xzf", tgz, "-C", unpack], { encoding: "utf8" });
  if (tar.status !== 0) fail(`Could not extract ${tgz}: ${tar.stderr}`);
  const dest = join(APP, "node_modules", ...name.split("/"));
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(join(dest, ".."), { recursive: true });
  renameSync(join(unpack, "package"), dest);
  console.log(`  + ${name}@${version}`);
}
rmSync(tmp, { recursive: true, force: true });
if (!existsSync(join(APP, "node_modules", "sharp", "package.json"))) {
  cpSync(join(ROOT, "node_modules", "sharp"), join(APP, "node_modules", "sharp"), { recursive: true });
  console.log("  + sharp (copied; not traced)");
}

// ---------------------------------------------------------------- 5. database engine files
step(5, "Checking the embedded database engine files");
const pgliteDist = join(APP, "node_modules", "@electric-sql", "pglite", "dist");
const needed = ["pglite.wasm", "pglite.data"];
if (!needed.every((f) => existsSync(join(pgliteDist, f)))) {
  cpSync(join(ROOT, "node_modules", "@electric-sql", "pglite"), join(APP, "node_modules", "@electric-sql", "pglite"), { recursive: true });
  console.log("  + @electric-sql/pglite copied in full (its WASM files were not traced)");
}
if (!needed.every((f) => existsSync(join(pgliteDist, f)))) fail("PGlite WASM files are missing from the bundle.");
console.log("  ✓ pglite.wasm, pglite.data");

// ---------------------------------------------------------------- 6. smoke test
step(6, "Smoke test: starting the bundle locally");
const smokeData = mkdtempSync(join(tmpdir(), "vyra-smoke-"));
const port = 3490;
const base = `http://127.0.0.1:${port}`;
let log = "";

/** Start the bundle the way the panel does (app.js), with local overrides. */
async function startBundle(extraEnv = {}) {
  const child = spawn(process.execPath, ["app.js"], {
    cwd: APP,
    // Local overrides win over .env.production (the loader never overwrites existing variables).
    // HOSTNAME imitates the machine name Linux exports; app.js must ignore it.
    env: { ...process.env, PORT: String(port), HOSTNAME: "machine-name.example", DATA_DIR: smokeData, INITIAL_ADMIN_EMAIL: "", SMTP_URL: "", MAIL_OUTBOX_DIR: "", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.status === 200) return { child, health: await res.json() };
    } catch {
      /* still starting */
    }
  }
  return { child, health: null };
}
async function stop(child) {
  child.kill();
  await new Promise((r) => setTimeout(r, 2000));
}
function smokeFail(msg) {
  console.error(log.slice(-3000));
  rmSync(smokeData, { recursive: true, force: true });
  fail(msg);
}

let run = await startBundle();
if (!run.health) smokeFail("Smoke test: /api/health never answered.");
// A browser keeps the language cookie the first visit sets; fetch doesn't, so send it.
const home = (await fetch(`${base}/`, { redirect: "manual", headers: { cookie: "vyra_locale=en" } })).status;
if (home !== 200) smokeFail(`Smoke test: home page answered ${home}, expected 200.`);
console.log(`  ✓ /api/health ok (database ${run.health.database?.latencyMs ?? "?"} ms), home page 200`);

// The daily cron backup, then a restore from it on a fresh start.
const backup = await fetch(`${base}/api/cron/backup`, { method: "POST", headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
const backupBody = backup.ok ? await backup.json() : null;
if (!backupBody?.name || !existsSync(join(smokeData, "backups", backupBody.name, "database.tar.gz"))) smokeFail(`Smoke test: backup failed (${backup.status}).`);
console.log(`  ✓ /api/cron/backup wrote backups/${backupBody.name} (${(backupBody.bytes / 1024 / 1024).toFixed(1)} MB)`);
await stop(run.child);

renameSync(join(smokeData, "pglite"), join(smokeData, "pglite-old"));
run = await startBundle({ RESTORE_BACKUP: backupBody.name });
if (!run.health || !log.includes("restoring the embedded database")) smokeFail("Smoke test: restore from backup failed.");
console.log("  ✓ restore from that backup (RESTORE_BACKUP) works");
await stop(run.child);
rmSync(smokeData, { recursive: true, force: true });

// ---------------------------------------------------------------- 7. zip
step(7, "Creating the zip");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16);
const zip = join(OUT, `vyra-ai-${stamp}.zip`);
const zipped = isWin
  ? spawnSync(TAR, ["-a", "-c", "-f", zip, "-C", APP, "."], { encoding: "utf8" })
  : spawnSync("zip", ["-qr", zip, "."], { cwd: APP, encoding: "utf8" });
if (zipped.status !== 0) fail(`Could not create the zip: ${zipped.stderr}`);
const mb = (statSync(zip).size / 1024 / 1024).toFixed(1);
console.log(`\n✔ Ready: ${zip} (${mb} MB)`);
console.log("  Upload and set it up as described in KURULUM.md (also inside the zip).");
console.log("  The zip contains .env.production with your secrets — don't share it.");
console.log(`  Site URL built in: ${site}`);

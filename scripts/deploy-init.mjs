// @ts-check
/**
 * Create .env.production for a Node hosting panel (cPanel / Plesk).  Usage: npm run deploy:init
 *
 * - Generates fresh APP_SECRET and CRON_SECRET.
 * - Copies the integrations you already use locally (Gemini, SMTP, Google, Turnstile) from
 *   .env.local, so the live site works the same way.
 * - Leaves placeholders for what only you know: the domain and the server folder for data.
 * Never overwrites an existing file and never prints any value — only which keys are set.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const TARGET = ".env.production";
if (existsSync(TARGET)) {
  console.error(`${TARGET} already exists — edit it directly (it is never overwritten).`);
  process.exit(1);
}

/** Minimal KEY=VALUE reader (same rules as the server's loader). */
function readEnv(file) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    if (v) out[m[1]] = v;
  }
  return out;
}

const local = readEnv(".env.local");
const secret = (bytes) => randomBytes(bytes).toString("base64url");
const copy = (key) => (local[key] ? `${key}=${local[key]}` : `# ${key}=`);

const lines = [
  "# VYRA AI — production settings for the hosting panel. Created by `npm run deploy:init`.",
  "# Keep this file private: it holds secrets. It is uploaded inside the app folder, never public_html.",
  "",
  "# 1) Your site address (https). Must be set BEFORE `npm run deploy:package` — it is built in.",
  "NEXT_PUBLIC_SITE_URL=https://ALAN-ADINIZ.com",
  "",
  "# 2) Folder for the database, uploads and backups: OUTSIDE public_html, e.g. /home/<cpanel-user>/vyra-data",
  "DATA_DIR=/home/CPANEL-KULLANICI/vyra-data",
  "",
  "# Secrets (generated now — back them up; losing APP_SECRET invalidates 2FA authenticators).",
  `APP_SECRET=${secret(48)}`,
  `CRON_SECRET=${secret(32)}`,
  "",
  "# The first administrator: register and confirm this account on the live site, restart the app",
  "# once, then delete this line. Only works while no admin exists.",
  `INITIAL_ADMIN_EMAIL=${local.INITIAL_ADMIN_EMAIL ?? "izzetpoyraz3333@gmail.com"}`,
  "",
  "# Email (verification codes, password reset, contact form).",
  copy("SMTP_URL"),
  copy("MAIL_FROM"),
  "",
  "# AI",
  copy("GEMINI_API_KEY"),
  "",
  "# Optional: Google sign-in (add {NEXT_PUBLIC_SITE_URL}/api/auth/google/callback in Google Cloud).",
  copy("GOOGLE_CLIENT_ID"),
  copy("GOOGLE_CLIENT_SECRET"),
  "",
  "# Optional but recommended for a public site: Cloudflare Turnstile (both keys).",
  copy("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
  copy("TURNSTILE_SECRET_KEY"),
  "",
  "# Backups kept by the daily cron (DATA_DIR/backups).",
  "BACKUP_KEEP=7",
  "",
];
writeFileSync(TARGET, lines.join("\n"), { mode: 0o600 });

const set = lines.filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split("=")[0]);
console.log(`${TARGET} created. Keys set: ${set.join(", ")}`);
console.log("Now edit NEXT_PUBLIC_SITE_URL and DATA_DIR, then run: npm run deploy:package");

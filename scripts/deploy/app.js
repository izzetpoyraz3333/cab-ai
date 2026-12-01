/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS on purpose: Passenger require()s this file. */
/*
 * Startup file for cPanel / Plesk "Node.js application" (Phusion Passenger).
 * Set "Application startup file" to app.js in the panel.
 *
 * Loads .env.production from this folder (variables set in the panel win — they are never
 * overwritten), then starts the Next.js standalone server. Passenger takes over the port.
 */
const fs = require("node:fs");
const path = require("node:path");

const envFile = path.join(__dirname, ".env.production");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let value = m[2];
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    if (value !== "") process.env[m[1]] = value;
  }
}

process.env.NODE_ENV = "production";
// Linux shells export HOSTNAME (the machine name). Next's standalone server would bind to it and
// then treat its own internal rewrites (/ → /en) as external, redirecting in a loop. Passenger
// manages the socket anyway, so ignore it unless explicitly asked for with LISTEN_HOSTNAME.
if (process.env.LISTEN_HOSTNAME) process.env.HOSTNAME = process.env.LISTEN_HOSTNAME;
else delete process.env.HOSTNAME;
if (!process.env.DATA_DIR) {
  console.error("[cab-ai] DATA_DIR is not set — the database would be created inside the app folder. Set it in .env.production.");
}

require("./server.js");

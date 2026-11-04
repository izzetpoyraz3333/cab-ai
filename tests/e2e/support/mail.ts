import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Where the E2E server writes emails (MAIL_OUTBOX_DIR in playwright.config.ts). */
export const OUTBOX = join(".data", "e2e", "outbox");

type Mail = { to: string; subject: string; text: string; at: string };

/** Wait for the newest email to `to` sent after `since` and return its six-digit code. */
export async function readCode(to: string, since: number, timeout = 15_000): Promise<string> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const files = await readdir(OUTBOX).catch(() => [] as string[]);
    const mails: Mail[] = [];
    for (const f of files) {
      try {
        mails.push(JSON.parse(await readFile(join(OUTBOX, f), "utf8")) as Mail);
      } catch {
        /* file still being written */
      }
    }
    const latest = mails.filter((m) => m.to === to && Date.parse(m.at) >= since - 1000).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    // The code is on its own line, or at the end of a "…: 123456" line (never inside a link).
    const code = latest?.text.match(/^(?:.*: )?(\d{6})$/m)?.[1];
    if (code) return code;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code emailed to ${to}`);
}

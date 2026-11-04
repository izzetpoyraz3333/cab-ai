import "server-only";
import { asService, one } from "@/lib/db";
import { emailTemplates, sendMail } from "@/lib/email/mailer";
import { publicEnv } from "@/lib/env/public";
import { sha256Hex } from "@/lib/security/crypto";

/*
 * New-device sign-in alerts. A "device" is browser family + OS + network prefix (/24 for
 * IPv4, /48 for IPv6), so a changing mobile IP in the same network doesn't alert every time.
 * The first sign-in of an account never alerts (there is nothing to compare with).
 */

export function describeDevice(userAgent: string): { browser: string; os: string } {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Unknown browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Mac OS X|Macintosh/.test(ua)
        ? "macOS"
        : /Android/.test(ua)
          ? "Android"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  return { browser, os };
}

export function networkPrefix(ip: string): string {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip.replace(/^::ffff:/, ""));
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  if (ip.includes(":")) {
    const groups = ip.split("::")[0].split(":").filter(Boolean);
    return `${groups.slice(0, 3).join(":") || "::"}::/48`;
  }
  return "unknown";
}

export function deviceFingerprint(ip: string, userAgent: string) {
  const { browser, os } = describeDevice(userAgent);
  const network = networkPrefix(ip);
  return { fingerprint: sha256Hex(`${browser}|${os}|${network}`), label: `${browser} · ${os} · ${network}` };
}

/**
 * Record the device for this sign-in; email the owner if it is new for an account that has
 * signed in before. Never throws — an alert must not block signing in.
 */
export async function noteSignIn(userId: string, ip: string, userAgent: string): Promise<{ isNew: boolean; alerted: boolean }> {
  try {
    const { fingerprint, label } = deviceFingerprint(ip, userAgent);
    const result = await asService(async (tx) => {
      const known = await one<{ known: number }>(tx, "select count(*)::int as known from auth.known_devices where user_id = $1", [userId]);
      const inserted = await tx.query(
        `insert into auth.known_devices (user_id, fingerprint, label) values ($1, $2, $3)
         on conflict (user_id, fingerprint) do update set last_seen_at = now()
         returning (xmax = 0) as inserted`,
        [userId, fingerprint, label],
      );
      const isNew = Boolean((inserted.rows[0] as { inserted?: boolean } | undefined)?.inserted);
      const user = await one<{ email: string; locale: "en" | "tr" | null }>(
        tx,
        "select u.email, p.locale from auth.users u left join public.profiles p on p.id = u.id where u.id = $1",
        [userId],
      );
      return { isNew, hadDevices: (known?.known ?? 0) > 0, user };
    });
    if (!result.isNew || !result.hadDevices || !result.user) return { isNew: result.isNew, alerted: false };
    const locale = result.user.locale === "tr" ? "tr" : "en";
    const link = new URL("/dashboard/settings/security", publicEnv.siteUrl).toString();
    await sendMail({ to: result.user.email, ...emailTemplates.newSignIn(locale, { device: label, when: new Date(), link }) });
    return { isNew: true, alerted: true };
  } catch (error) {
    console.error("[devices] sign-in alert failed", error instanceof Error ? error.message : error);
    return { isNew: false, alerted: false };
  }
}

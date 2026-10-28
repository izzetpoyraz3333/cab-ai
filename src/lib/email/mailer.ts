import "server-only";
import { getServerEnv } from "@/lib/env/server";
import type { Locale } from "@/i18n/config";

/*
 * Transactional email. With SMTP_URL set, mail goes out over SMTP (use smtps:// or a
 * server that supports STARTTLS). Without it — local development — the message is
 * written to the server console so verification and reset links still work.
 */

type Mail = { to: string; subject: string; text: string; html: string };

let transport: Promise<{ sendMail: (m: Mail & { from: string }) => Promise<unknown> }> | undefined;

async function getTransport() {
  const url = getServerEnv().SMTP_URL;
  if (!url) return null;
  const parsed = new URL(url);
  const secure = parsed.protocol === "smtps:";
  transport ??= import("nodemailer").then((nm) =>
    nm.default.createTransport({
      host: parsed.hostname,
      port: Number(parsed.port) || (secure ? 465 : 587),
      secure,
      // Never downgrade: on port 587 the server must offer STARTTLS.
      requireTLS: !secure,
      tls: { minVersion: "TLSv1.2" },
      auth: parsed.username ? { user: decodeURIComponent(parsed.username), pass: decodeURIComponent(parsed.password) } : undefined,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  );
  return transport;
}

export async function sendMail(mail: Mail) {
  const t = await getTransport();
  if (!t) {
    if (process.env.NODE_ENV === "production") {
      console.error(`[mail] SMTP_URL is not set; email "${mail.subject}" to ${mail.to} was NOT sent.`);
      return;
    }
    console.info(`\n[mail:dev] To: ${mail.to}\n[mail:dev] Subject: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  await t.sendMail({ ...mail, from: getServerEnv().MAIL_FROM });
}

export function isMailConfigured() {
  return Boolean(getServerEnv().SMTP_URL);
}

// ---------------------------------------------------------------- templates

const copy = {
  en: {
    verifySubject: "Confirm your VYRA AI email",
    verifyIntro: "Confirm your email address to finish creating your VYRA AI account.",
    verifyCta: "Confirm email",
    resetSubject: "Reset your VYRA AI password",
    resetIntro: "Someone (hopefully you) asked to reset the password for this account.",
    resetCta: "Choose a new password",
    expires: "This link expires in {hours} hour(s). If you didn't request it, you can ignore this email.",
  },
  tr: {
    verifySubject: "VYRA AI e-postanızı onaylayın",
    verifyIntro: "VYRA AI hesabınızı tamamlamak için e-posta adresinizi onaylayın.",
    verifyCta: "E-postayı onayla",
    resetSubject: "VYRA AI şifrenizi sıfırlayın",
    resetIntro: "Bu hesap için şifre sıfırlama istendi (umarız sizdiniz).",
    resetCta: "Yeni şifre belirle",
    expires: "Bu bağlantı {hours} saat geçerlidir. İstemediyseniz bu e-postayı yok sayabilirsiniz.",
  },
} as const;

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function render(locale: Locale, kind: "verify" | "reset", link: string, hours: number): Omit<Mail, "to"> {
  const c = copy[locale];
  const subject = kind === "verify" ? c.verifySubject : c.resetSubject;
  const intro = kind === "verify" ? c.verifyIntro : c.resetIntro;
  const cta = kind === "verify" ? c.verifyCta : c.resetCta;
  const expires = c.expires.replace("{hours}", String(hours));
  const text = `${intro}\n\n${cta}: ${link}\n\n${expires}`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:480px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">VYRA <span style="color:#c4b5fd">AI</span></p>
<p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#8b5cf6;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(cta)}</a></p>
<p style="color:#9698ad;font-size:13px">${escapeHtml(expires)}</p>
</div></body></html>`;
  return { subject, text, html };
}

export const emailTemplates = {
  verify: (locale: Locale, link: string) => render(locale, "verify", link, 24),
  reset: (locale: Locale, link: string) => render(locale, "reset", link, 1),
};

import "server-only";
import { getServerEnv } from "@/lib/env/server";
import type { Locale } from "@/i18n/config";

/*
 * Transactional email. With SMTP_URL set, mail goes out over SMTP (use smtps:// or a
 * server that supports STARTTLS). Without it — local development — the message is
 * written to the server console so verification and reset links still work.
 */

type Mail = { to: string; subject: string; text: string; html: string; replyTo?: string };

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
      // Fail fast instead of hanging the request when the host blocks SMTP.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: parsed.username ? { user: decodeURIComponent(parsed.username), pass: decodeURIComponent(parsed.password) } : undefined,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  );
  return transport;
}

async function writeOutbox(mail: Mail) {
  const dir = getServerEnv().MAIL_OUTBOX_DIR;
  if (!dir) return;
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  await writeFile(join(dir, name), JSON.stringify({ to: mail.to, subject: mail.subject, text: mail.text, at: new Date().toISOString() }));
}

/** "Cab Ai <hello@example.com>" -> { name, email } */
function parseFrom(from: string) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1].replace(/^"|"$/g, "") || undefined, email: match[2] } : { email: from.trim() };
}

/** Send through Brevo's HTTPS API (port 443), which works where SMTP ports are blocked. */
async function sendViaBrevo(apiKey: string, mail: Mail) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: parseFrom(getServerEnv().MAIL_FROM),
      to: [{ email: mail.to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
      ...(mail.replyTo ? { replyTo: { email: mail.replyTo } } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`[mail] Brevo send failed: HTTP ${res.status} ${detail}`);
  }
}

export async function sendMail(mail: Mail) {
  const brevoKey = getServerEnv().BREVO_API_KEY;
  if (brevoKey) return sendViaBrevo(brevoKey, mail);
  const t = await getTransport();
  if (!t) {
    await writeOutbox(mail);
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
  const env = getServerEnv();
  return Boolean(env.BREVO_API_KEY || env.SMTP_URL);
}

// ---------------------------------------------------------------- templates

const copy = {
  en: {
    verifySubject: "Confirm your Cab Ai email",
    verifyIntro: "Confirm your email address to finish creating your Cab Ai account.",
    verifyCta: "Confirm email",
    verifyCode: "Or enter this code on the confirmation page:",
    resetCode: "Or enter this code on the reset page:",
    codeExpires: "The code expires in {minutes} minutes.",
    resetSubject: "Reset your Cab Ai password",
    resetIntro: "Someone (hopefully you) asked to reset the password for this account.",
    resetCta: "Choose a new password",
    expires: "This link expires in {hours} hour(s). If you didn't request it, you can ignore this email.",
  },
  tr: {
    verifySubject: "Cab Ai e-postanızı onaylayın",
    verifyIntro: "Cab Ai hesabınızı tamamlamak için e-posta adresinizi onaylayın.",
    verifyCta: "E-postayı onayla",
    verifyCode: "Ya da onay sayfasına bu kodu girin:",
    resetCode: "Ya da sıfırlama sayfasına bu kodu girin:",
    codeExpires: "Kod {minutes} dakika geçerlidir.",
    resetSubject: "Cab Ai şifrenizi sıfırlayın",
    resetIntro: "Bu hesap için şifre sıfırlama istendi (umarız sizdiniz).",
    resetCta: "Yeni şifre belirle",
    expires: "Bu bağlantı {hours} saat geçerlidir. İstemediyseniz bu e-postayı yok sayabilirsiniz.",
  },
} as const;

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type EmailCode = { value: string; minutes: number };

function codeBlock(code: string) {
  return `<p style="font-family:ui-monospace,monospace;font-size:28px;letter-spacing:8px;font-weight:600;background:#0f1019;border-radius:8px;padding:14px;text-align:center">${escapeHtml(code)}</p>`;
}

function render(locale: Locale, kind: "verify" | "reset", link: string, hours: number, code?: EmailCode): Omit<Mail, "to"> {
  const c = copy[locale];
  const subject = kind === "verify" ? c.verifySubject : c.resetSubject;
  const intro = kind === "verify" ? c.verifyIntro : c.resetIntro;
  const cta = kind === "verify" ? c.verifyCta : c.resetCta;
  const expires = c.expires.replace("{hours}", String(hours));
  const codeIntro = kind === "verify" ? c.verifyCode : c.resetCode;
  const codeExpires = code ? c.codeExpires.replace("{minutes}", String(code.minutes)) : "";
  const codeText = code ? `\n\n${codeIntro} ${code.value}\n${codeExpires}` : "";
  const text = `${intro}\n\n${cta}: ${link}${codeText}\n\n${expires}`;
  const codeHtml = code ? `<p>${escapeHtml(codeIntro)}</p>${codeBlock(code.value)}<p style="color:#9698ad;font-size:13px">${escapeHtml(codeExpires)}</p>` : "";
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:480px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">Cab <span style="color:#c4b5fd">Ai</span></p>
<p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(cta)}</a></p>
${codeHtml}
<p style="color:#9698ad;font-size:13px">${escapeHtml(expires)}</p>
</div></body></html>`;
  return { subject, text, html };
}

const signInCopy = {
  en: {
    subject: "New sign-in to your Cab Ai account",
    intro: "Your account was just signed in to from a device or network we haven't seen before.",
    details: "Device: {device}\nTime: {when}",
    ifYou: "If this was you, there's nothing to do.",
    ifNot: "If it wasn't, change your password and sign out of all devices right away:",
    cta: "Review security",
  },
  tr: {
    subject: "Cab Ai hesabınıza yeni giriş",
    intro: "Hesabınıza az önce daha önce görmediğimiz bir cihazdan veya ağdan giriş yapıldı.",
    details: "Cihaz: {device}\nZaman: {when}",
    ifYou: "Bu sizseniz bir şey yapmanıza gerek yok.",
    ifNot: "Siz değilseniz hemen şifrenizi değiştirin ve tüm cihazlardan çıkış yapın:",
    cta: "Güvenliği gözden geçir",
  },
} as const;

function renderSignIn(locale: Locale, { device, when, link }: { device: string; when: Date; link: string }): Omit<Mail, "to"> {
  const c = signInCopy[locale];
  const time = new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(when) + " UTC";
  const details = c.details.replace("{device}", device).replace("{when}", time);
  const text = `${c.intro}\n\n${details}\n\n${c.ifYou}\n${c.ifNot}\n${link}`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:480px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">Cab <span style="color:#c4b5fd">Ai</span></p>
<p>${escapeHtml(c.intro)}</p>
<p style="background:#0f1019;border-radius:8px;padding:12px;font-family:ui-monospace,monospace;font-size:13px;white-space:pre-line">${escapeHtml(details)}</p>
<p>${escapeHtml(c.ifYou)}<br>${escapeHtml(c.ifNot)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#8b5cf6;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(c.cta)}</a></p>
</div></body></html>`;
  return { subject: c.subject, text, html };
}

const digestCopy = {
  en: {
    subject: "Your week on Cab Ai",
    hello: "Hi {name}, here's what happened this week.",
    posts: "New from people you follow",
    challenges: "Open challenges",
    ends: "ends {date}",
    unread: "You have {n} unread notifications.",
    cta: "Open Cab Ai",
    footer: "You get this because you turned on the weekly digest. Turn it off any time in Settings → Privacy:",
  },
  tr: {
    subject: "Cab Ai'da bu hafta",
    hello: "Merhaba {name}, bu hafta olanlar burada.",
    posts: "Takip ettiklerinden yeni paylaşımlar",
    challenges: "Açık yarışmalar",
    ends: "bitiş {date}",
    unread: "{n} okunmamış bildirimin var.",
    cta: "Cab Ai'ı aç",
    footer: "Bu e-postayı haftalık özeti açtığın için alıyorsun. İstediğin zaman Ayarlar → Gizlilik bölümünden kapatabilirsin:",
  },
} as const;

type DigestMail = {
  name: string;
  posts: { id: string; title: string; author: string }[];
  challenges: { id: string; title: string; endsAt: string }[];
  unread: number;
};

function renderDigest(locale: Locale, d: DigestMail, site: string): Omit<Mail, "to"> {
  const c = digestCopy[locale];
  const url = (path: string) => new URL(path, site).toString();
  const date = (iso: string) => new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));
  const hello = c.hello.replace("{name}", d.name);
  const settings = url("/dashboard/settings/privacy");
  const lines = [hello, ""];
  if (d.posts.length) lines.push(c.posts, ...d.posts.map((p) => `- ${p.title} (${p.author}): ${url(`/community/posts/${p.id}`)}`), "");
  if (d.challenges.length) lines.push(c.challenges, ...d.challenges.map((ch) => `- ${ch.title}, ${c.ends.replace("{date}", date(ch.endsAt))}: ${url(`/community/challenges/${ch.id}`)}`), "");
  if (d.unread) lines.push(c.unread.replace("{n}", String(d.unread)), "");
  lines.push(`${c.cta}: ${url("/dashboard")}`, "", `${c.footer} ${settings}`);

  const list = (items: { href: string; label: string; meta: string }[]) =>
    `<ul style="padding-left:18px">${items.map((i) => `<li style="margin:6px 0"><a href="${escapeHtml(i.href)}" style="color:#c4b5fd">${escapeHtml(i.label)}</a> <span style="color:#9698ad">${escapeHtml(i.meta)}</span></li>`).join("")}</ul>`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:520px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">Cab <span style="color:#c4b5fd">Ai</span></p>
<p>${escapeHtml(hello)}</p>
${d.posts.length ? `<p style="font-weight:600;margin-top:20px">${escapeHtml(c.posts)}</p>${list(d.posts.map((p) => ({ href: url(`/community/posts/${p.id}`), label: p.title, meta: p.author })))}` : ""}
${d.challenges.length ? `<p style="font-weight:600;margin-top:20px">${escapeHtml(c.challenges)}</p>${list(d.challenges.map((ch) => ({ href: url(`/community/challenges/${ch.id}`), label: ch.title, meta: c.ends.replace("{date}", date(ch.endsAt)) })))}` : ""}
${d.unread ? `<p>${escapeHtml(c.unread.replace("{n}", String(d.unread)))}</p>` : ""}
<p><a href="${escapeHtml(url("/dashboard"))}" style="display:inline-block;background:#8b5cf6;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(c.cta)}</a></p>
<p style="color:#9698ad;font-size:12px">${escapeHtml(c.footer)} <a href="${escapeHtml(settings)}" style="color:#9698ad">${escapeHtml(settings)}</a></p>
</div></body></html>`;
  return { subject: c.subject, text: lines.join("\n"), html };
}

const mfaCopy = {
  en: {
    subject: "Your Cab Ai sign-in code: {code}",
    intro: "Use this code to finish signing in. It expires in {minutes} minutes.",
    warn: "If you didn't try to sign in, someone may know your password — change it now.",
  },
  tr: {
    subject: "Cab Ai giriş kodunuz: {code}",
    intro: "Girişi tamamlamak için bu kodu kullanın. Kod {minutes} dakika geçerlidir.",
    warn: "Giriş yapmaya çalışan siz değilseniz şifreniz başkasının elinde olabilir — hemen değiştirin.",
  },
} as const;

function renderMfaCode(locale: Locale, code: string, minutes: number): Omit<Mail, "to"> {
  const c = mfaCopy[locale];
  const intro = c.intro.replace("{minutes}", String(minutes));
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:480px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">Cab <span style="color:#c4b5fd">Ai</span></p>
<p>${escapeHtml(intro)}</p>
${codeBlock(code)}
<p style="color:#9698ad;font-size:13px">${escapeHtml(c.warn)}</p>
</div></body></html>`;
  return { subject: c.subject.replace("{code}", code), text: `${intro}\n\n${code}\n\n${c.warn}`, html };
}

/** A contact-form message for the site owner. Always English (it goes to the team inbox). */
function renderContact(m: { name: string; email: string; topic: string; message: string }): Omit<Mail, "to"> {
  // Header values: strip line breaks so nothing can be injected into the subject.
  const name = m.name.replace(/[\r\n]+/g, " ").slice(0, 100);
  const subject = `[Cab Ai contact · ${m.topic}] ${name}`;
  const text = `From: ${name} <${m.email}>\nTopic: ${m.topic}\n\n${m.message}`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090f;color:#f5f5fa;padding:32px">
<div style="max-width:560px;margin:auto;background:#151622;border-radius:12px;padding:28px">
<p style="font-weight:600;font-size:16px">Cab <span style="color:#c4b5fd">Ai</span> · contact form</p>
<p style="color:#9698ad;font-size:13px">From <strong style="color:#f5f5fa">${escapeHtml(name)}</strong> &lt;${escapeHtml(m.email)}&gt; · ${escapeHtml(m.topic)}</p>
<p style="white-space:pre-line;background:#0f1019;border-radius:8px;padding:14px">${escapeHtml(m.message)}</p>
<p style="color:#9698ad;font-size:12px">Reply to this email to answer ${escapeHtml(name)} directly.</p>
</div></body></html>`;
  return { subject, text, html, replyTo: m.email };
}

export const emailTemplates = {
  contact: renderContact,
  verify: (locale: Locale, link: string, code?: EmailCode) => render(locale, "verify", link, 24, code),
  reset: (locale: Locale, link: string, code?: EmailCode) => render(locale, "reset", link, 1, code),
  mfaCode: (locale: Locale, code: string, minutes: number) => renderMfaCode(locale, code, minutes),
  newSignIn: (locale: Locale, info: { device: string; when: Date; link: string }) => renderSignIn(locale, info),
  digest: (locale: Locale, data: DigestMail, site: string) => renderDigest(locale, data, site),
};

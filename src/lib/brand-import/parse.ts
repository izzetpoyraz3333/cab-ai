/*
 * Extract brand facts from a web page's HTML without running it: name, description, language,
 * colours and fonts. Everything returned is plain text that ends up in form fields (React
 * escapes it); nothing is rendered as markup. Pure function so it can be unit-tested.
 */

export type BrandSuggestion = {
  name?: string;
  description?: string;
  language?: string;
  colors: string[];
  typography?: string;
  websiteUrl: string;
};

const LANGS: Record<string, string> = { en: "English", tr: "Turkish", de: "German", fr: "French", es: "Spanish", it: "Italian", pt: "Portuguese", ar: "Arabic" };
const GENERIC_FONTS = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "inherit", "initial", "unset", "-apple-system", "blinkmacsystemfont", "segoe ui", "roboto", "helvetica", "helvetica neue", "arial", "apple color emoji", "segoe ui emoji", "noto color emoji", "var"]);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", hellip: "…" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const clean = (s: string | undefined, max: number) => {
  if (!s) return undefined;
  const v = decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : undefined;
};

/** Attributes of every <meta> / <link> tag, lower-cased names. */
function tags(html: string, name: "meta" | "link"): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  for (const m of html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([a-z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
      attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5] ?? "";
    }
    out.push(attrs);
  }
  return out;
}

function meta(metas: Record<string, string>[], key: string): string | undefined {
  const k = key.toLowerCase();
  return metas.find((m) => (m.name ?? m.property ?? "").toLowerCase() === k)?.content;
}

// ---------------------------------------------------------------- colours

function toHex(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
    return `#${h}`;
  }
  m = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) < (m[4].endsWith("%") ? 50 : 0.5)) return null; // mostly transparent
    const [r, g, b] = [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)));
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  }
  return null;
}

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** True for whites, blacks and greys — page chrome rather than brand colour. */
function isNeutral(hex: string) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min < 28 || max < 30 || min > 235;
}

const distance = (a: string, b: string) => {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
};

function pickColors(html: string, metas: Record<string, string>[], links: Record<string, string>[]): string[] {
  const score = new Map<string, number>();
  const add = (raw: string | undefined, weight: number) => {
    const hex = raw ? toHex(raw) : null;
    if (hex && !isNeutral(hex)) score.set(hex, (score.get(hex) ?? 0) + weight);
  };
  // Declared brand colours weigh most.
  add(meta(metas, "theme-color"), 50);
  add(meta(metas, "msapplication-tilecolor"), 30);
  for (const l of links) if ((l.rel ?? "").toLowerCase().includes("mask-icon")) add(l.color, 30);

  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n") + "\n" + [...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join(";");
  // Custom properties named like brand colours count extra.
  for (const m of css.matchAll(/--[\w-]*(?:primary|brand|accent|main|secondary)[\w-]*\s*:\s*(#[0-9a-f]{3,6}\b|rgba?\([^)]*\))/gi)) add(m[1], 8);
  for (const m of css.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi)) add(m[0], 1);

  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const picked: string[] = [];
  for (const hex of ranked) {
    if (picked.every((p) => distance(p, hex) > 40)) picked.push(hex);
    if (picked.length === 5) break;
  }
  return picked;
}

// ---------------------------------------------------------------- fonts

function pickFonts(html: string, links: Record<string, string>[]): string | undefined {
  const fonts: string[] = [];
  const push = (f: string) => {
    const name = f.replace(/["']/g, "").replace(/\+/g, " ").trim();
    if (name && name.length <= 40 && !GENERIC_FONTS.has(name.toLowerCase()) && !name.startsWith("var(") && !fonts.some((x) => x.toLowerCase() === name.toLowerCase())) fonts.push(name);
  };
  for (const l of links) {
    const href = decodeEntities(l.href ?? "");
    if (/fonts\.googleapis\.com\/css/i.test(href)) {
      for (const m of href.matchAll(/family=([^&:;]+)/gi)) push(decodeURIComponent(m[1]));
    }
  }
  for (const m of html.matchAll(/font-family\s*:\s*([^;}"]+)/gi)) push(m[1].split(",")[0]);
  return fonts.length ? fonts.slice(0, 3).join(", ") : undefined;
}

// ---------------------------------------------------------------- name

/** "Acme — Rockets for everyone | Home" → "Acme". */
function nameFromTitle(title: string | undefined): string | undefined {
  if (!title) return undefined;
  const parts = title.split(/\s+[|–—·•:-]\s+/).map((p) => p.trim()).filter(Boolean);
  const generic = /^(home|homepage|anasayfa|ana sayfa|welcome|official site|resmi site)$/i;
  return parts.filter((p) => !generic.test(p)).sort((a, b) => a.length - b.length)[0];
}

export function parseBrandHtml(html: string, pageUrl: URL): BrandSuggestion {
  const head = html.slice(0, 600_000);
  const metas = tags(head, "meta");
  const links = tags(head, "link");
  const title = clean(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200);
  const h1 = clean(head.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1], 200);

  const name = clean(meta(metas, "og:site_name"), 80) ?? clean(meta(metas, "application-name"), 80) ?? clean(nameFromTitle(title), 80);
  const description = clean(meta(metas, "description"), 600) ?? clean(meta(metas, "og:description"), 600) ?? h1;
  const lang = (head.match(/<html\b[^>]*\blang\s*=\s*["']?([a-z]{2})/i)?.[1] ?? meta(metas, "og:locale")?.slice(0, 2) ?? "").toLowerCase();

  return {
    name,
    description,
    language: LANGS[lang],
    colors: pickColors(head, metas, links),
    typography: pickFonts(head, links),
    websiteUrl: pageUrl.origin + (pageUrl.pathname === "/" ? "" : pageUrl.pathname),
  };
}

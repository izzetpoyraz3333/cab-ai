/*
 * Pure layout helpers for the post designer (canvas). Kept free of DOM types so they can be
 * unit-tested.
 */

export const POST_FORMATS = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
  landscape: { width: 1200, height: 627 },
} as const;
export type PostFormat = keyof typeof POST_FORMATS;

export const POST_TEMPLATES = ["overlay", "card", "split", "frame"] as const;
export type PostTemplate = (typeof POST_TEMPLATES)[number];

/** Break text into lines that fit `maxWidth`, using the supplied measuring function. Long words are kept whole. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number, maxLines = 6): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[.,;:!?]?$/, "")}…`;
  return kept;
}

/**
 * Where to draw an image so it covers a box (like CSS object-fit: cover), scaled by `zoom` and
 * shifted by `offset` (fractions of the overflow, -1…1).
 */
export function coverRect(
  img: { width: number; height: number },
  box: { x: number; y: number; width: number; height: number },
  zoom = 1,
  offset = { x: 0, y: 0 },
) {
  const scale = Math.max(box.width / img.width, box.height / img.height) * Math.max(1, zoom);
  const width = img.width * scale;
  const height = img.height * scale;
  const overflowX = (width - box.width) / 2;
  const overflowY = (height - box.height) / 2;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: box.x - overflowX + clamp(offset.x) * overflowX,
    y: box.y - overflowY + clamp(offset.y) * overflowY,
    width,
    height,
  };
}

/** Whether white or near-black text reads better on a colour (WCAG relative luminance). */
export function readableOn(hex: string): "#ffffff" | "#0b0b14" {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? "#0b0b14" : "#ffffff";
}

/** A file name for the export, e.g. "cold-brew-zero-queue-square.png". */
export function exportName(title: string, format: PostFormat) {
  const slug = title
    .toLowerCase()
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "vyra-post"}-${format}.png`;
}

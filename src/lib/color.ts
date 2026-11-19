/*
 * Colour maths for the palette tool and brand guides: conversions, WCAG 2.1 contrast and
 * colour harmonies. Pure functions, no DOM.
 */

export type Rgb = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };

export const HEX_RE = /^#(?:[0-9a-f]{3}){1,2}$/i;

export function normalizeHex(hex: string): string {
  const h = hex.trim().replace(/^#?/, "#").toLowerCase();
  if (!HEX_RE.test(h)) throw new Error(`invalid colour: ${hex}`);
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(normalizeHex(hex).slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}

export function hexToHsl(hex: string): Hsl {
  const { r, g, b } = hexToRgb(hex);
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  if (ss === 0) return rgbToHex({ r: ll * 255, g: ll * 255, b: ll * 255 });
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const channel = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return rgbToHex({ r: channel(hh + 1 / 3) * 255, g: channel(hh) * 255, b: channel(hh - 1 / 3) * 255 });
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2.1 contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Highest WCAG level a text/background pair passes: AAA, AA, AA for large text only, or fail. */
export function wcagLevel(ratio: number): "AAA" | "AA" | "AA-large" | "fail" {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA-large";
  return "fail";
}

const rotate = (hex: string, deg: number) => {
  const c = hexToHsl(hex);
  return hslToHex({ ...c, h: c.h + deg });
};

/** Classic harmonies around a base colour, plus tints and shades for UI states. */
export function harmonies(base: string) {
  const hex = normalizeHex(base);
  const { h, s, l } = hexToHsl(hex);
  return {
    complementary: [hex, rotate(hex, 180)],
    analogous: [rotate(hex, -30), hex, rotate(hex, 30)],
    triadic: [hex, rotate(hex, 120), rotate(hex, 240)],
    splitComplementary: [hex, rotate(hex, 150), rotate(hex, 210)],
    tints: [90, 75, 60].map((tl) => hslToHex({ h, s, l: Math.max(l, tl) })),
    shades: [35, 22, 12].map((sl) => hslToHex({ h, s, l: Math.min(l, sl) })),
  };
}

/** White or near-black, whichever reads better on `bg`. */
export function bestTextOn(bg: string): "#ffffff" | "#0b0b14" {
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#0b0b14") ? "#ffffff" : "#0b0b14";
}

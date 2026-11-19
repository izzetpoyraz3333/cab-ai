import { describe, expect, it } from "vitest";
import { bestTextOn, contrastRatio, harmonies, hexToHsl, hexToRgb, hslToHex, normalizeHex, wcagLevel } from "@/lib/color";
import { coverRect, exportName, readableOn, wrapText } from "@/lib/designer";

describe("colour maths", () => {
  it("converts between hex, rgb and hsl", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(hexToRgb("#7c3aed")).toEqual({ r: 124, g: 58, b: 237 });
    for (const c of ["#7c3aed", "#0ea5e9", "#c2410c", "#000000", "#ffffff", "#808080"]) expect(hslToHex(hexToHsl(c))).toBe(c);
    expect(() => normalizeHex("red")).toThrow();
  });

  it("computes WCAG contrast like the spec", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(contrastRatio("#ffffff", "#7c3aed")).toBeCloseTo(5.7, 1);
    expect(wcagLevel(7.1)).toBe("AAA");
    expect(wcagLevel(4.6)).toBe("AA");
    expect(wcagLevel(3.2)).toBe("AA-large");
    expect(wcagLevel(2)).toBe("fail");
    expect(bestTextOn("#fbbf24")).toBe("#0b0b14");
    expect(bestTextOn("#1e293b")).toBe("#ffffff");
  });

  it("builds harmonies around the base colour", () => {
    const h = harmonies("#ff0000");
    expect(h.complementary).toEqual(["#ff0000", "#00ffff"]);
    expect(h.triadic).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
    expect(h.tints).toHaveLength(3);
    expect(h.shades).toHaveLength(3);
  });
});

describe("post designer layout", () => {
  const measure = (s: string) => s.length * 10;
  it("wraps text to the width and truncates with an ellipsis", () => {
    expect(wrapText("one two three four", 100, measure)).toEqual(["one two", "three four"]);
    expect(wrapText("supercalifragilistic word", 50, measure)).toEqual(["supercalifragilistic", "word"]);
    const lines = wrapText("a b c d e f g h", 10, measure, 3);
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith("…")).toBe(true);
  });

  it("covers the box like object-fit: cover, with zoom and offset", () => {
    const r = coverRect({ width: 2000, height: 1000 }, { x: 0, y: 0, width: 1000, height: 1000 });
    expect(r).toEqual({ x: -500, y: 0, width: 2000, height: 1000 });
    const shifted = coverRect({ width: 2000, height: 1000 }, { x: 0, y: 0, width: 1000, height: 1000 }, 1, { x: 1, y: 0 });
    expect(shifted.x).toBe(0);
    expect(coverRect({ width: 1000, height: 1000 }, { x: 0, y: 0, width: 1000, height: 1000 }, 2).width).toBe(2000);
  });

  it("picks readable text and safe file names", () => {
    expect(readableOn("#ffffff")).toBe("#0b0b14");
    expect(readableOn("#111827")).toBe("#ffffff");
    expect(exportName("Günün ilk zaferi: bir kutuda!", "story")).toBe("gunun-ilk-zaferi-bir-kutuda-story.png");
    expect(exportName("???", "square")).toBe("vyra-post-square.png");
  });
});

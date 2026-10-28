import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { matchAcceptLanguage } from "@/i18n/config";
import { en } from "@/i18n/dictionaries/en";
import { tr } from "@/i18n/dictionaries/tr";
import { fmt, formatNumber, relativeTime } from "@/i18n/format";
import { getDictionary, translateValidation } from "@/i18n";

type Tree = { [key: string]: unknown };

function leaves(node: unknown, prefix = ""): [string, string][] {
  if (typeof node === "string") return [[prefix, node]];
  if (Array.isArray(node)) return node.flatMap((v, i) => leaves(v, `${prefix}[${i}]`));
  if (node && typeof node === "object") return Object.entries(node as Tree).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  return [];
}

describe("dictionaries", () => {
  const enLeaves = new Map(leaves(en));
  const trLeaves = new Map(leaves(tr));

  it("have exactly the same keys and array lengths", () => {
    expect([...trLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort());
  });

  it("have no empty Turkish strings where English has text", () => {
    const empty = [...enLeaves].filter(([key, value]) => value.trim() && !trLeaves.get(key)?.trim()).map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("are actually translated (most Turkish strings differ from English)", () => {
    const same = [...enLeaves].filter(([key, value]) => trLeaves.get(key) === value && value.length > 12).map(([k]) => k);
    // Brand names, platform names and code-like strings may legitimately match.
    expect(same.length).toBeLessThan(enLeaves.size * 0.08);
  });

  it("keep the same {placeholders} in both languages", () => {
    const mismatched = [...enLeaves]
      .filter(([key, value]) => {
        // {{double}} braces are literal template examples, not interpolation slots.
        const slots = /(?<!\{)\{\w+\}(?!\})/g;
        const a = (value.match(slots) ?? []).sort().join();
        const b = (trLeaves.get(key)?.match(slots) ?? []).sort().join();
        return a !== b;
      })
      .map(([key]) => key);
    expect(mismatched).toEqual([]);
  });
});

describe("validation keys", () => {
  it("every v.* key used in a schema exists in the dictionary", () => {
    const dir = join(process.cwd(), "src", "lib", "validation");
    const used = new Set<string>();
    for (const file of readdirSync(dir)) {
      for (const m of readFileSync(join(dir, file), "utf8").matchAll(/"v\.(\w+)(?::\d+)?"|`v\.(\w+):/g)) used.add(m[1] ?? m[2]);
    }
    expect(used.size).toBeGreaterThan(20);
    for (const key of used) expect(Object.keys(en.validation), key).toContain(key);
  });

  it("translates keys with arguments and passes other text through", () => {
    expect(translateValidation("v.emailInvalid", getDictionary("tr"))).toBe("Geçerli bir e-posta adresi girin.");
    expect(translateValidation("v.max:120", getDictionary("en"))).toBe("Keep this under 120 characters.");
    expect(translateValidation("v.unknownKey", getDictionary("en"))).toBe(en.validation.invalid);
    expect(translateValidation("Already translated", getDictionary("en"))).toBe("Already translated");
    expect(translateValidation(undefined, getDictionary("en"))).toBeUndefined();
  });
});

describe("language negotiation", () => {
  it.each([
    ["tr-TR,tr;q=0.9,en;q=0.8", "tr"],
    ["en-US,en;q=0.9", "en"],
    ["de-DE,tr;q=0.7", "tr"],
    ["fr-FR", "en"],
    [null, "en"],
    ["en;q=0.2,tr;q=0.8", "tr"],
  ])("%s → %s", (header, expected) => {
    expect(matchAcceptLanguage(header)).toBe(expected);
  });
});

describe("formatting", () => {
  it("interpolates and leaves unknown placeholders visible", () => {
    expect(fmt("{n} of {total}", { n: 2, total: 5 })).toBe("2 of 5");
    expect(fmt("Hello {name}")).toBe("Hello {name}");
  });
  it("formats numbers and relative time per locale", () => {
    expect(formatNumber(1000, "en")).toBe("1,000");
    expect(formatNumber(1000, "tr")).toBe("1.000");
    const now = new Date("2026-10-28T12:00:00Z");
    expect(relativeTime("2026-10-28T10:00:00Z", "en", now)).toBe("2 hours ago");
    expect(relativeTime("2026-10-28T10:00:00Z", "tr", now)).toBe("2 saat önce");
  });
});

import { describe, expect, it } from "vitest";
import { similarity, wordDiff } from "@/lib/diff";

describe("wordDiff", () => {
  it("marks added and removed words and keeps the text intact", () => {
    const parts = wordDiff("Cold brew for busy mornings", "Cold brew for lazy Sunday mornings");
    expect(parts).toEqual([
      { type: "same", text: "Cold brew for " },
      { type: "removed", text: "busy " },
      { type: "added", text: "lazy Sunday " },
      { type: "same", text: "mornings" },
    ]);
    expect(parts.filter((p) => p.type !== "removed").map((p) => p.text).join("")).toBe("Cold brew for lazy Sunday mornings");
    expect(parts.filter((p) => p.type !== "added").map((p) => p.text).join("")).toBe("Cold brew for busy mornings");
  });

  it("ignores case when matching and handles empty sides", () => {
    expect(wordDiff("Hello World", "hello world").every((p) => p.type === "same")).toBe(true);
    expect(wordDiff("", "new text")).toEqual([{ type: "added", text: "new text" }]);
    expect(wordDiff("old", "")).toEqual([{ type: "removed", text: "old" }]);
  });

  it("scores similarity", () => {
    expect(similarity(wordDiff("a b c", "a b c"))).toBe(100);
    expect(similarity(wordDiff("one two", "three four"))).toBe(0);
    expect(similarity(wordDiff("", ""))).toBe(100);
  });
});

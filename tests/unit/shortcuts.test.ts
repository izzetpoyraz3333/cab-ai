import { describe, expect, it } from "vitest";
import { isTypingTarget, resolveShortcut } from "@/lib/shortcuts";

describe("keyboard shortcuts", () => {
  it("resolves go-to sequences, search and help", () => {
    expect(resolveShortcut(["g"])).toEqual({ type: "pending" });
    expect(resolveShortcut(["g", "l"])).toEqual({ type: "go", href: "/dashboard/library" });
    expect(resolveShortcut(["G", "C"])).toEqual({ type: "go", href: "/dashboard/create" });
    expect(resolveShortcut(["/"])).toEqual({ type: "search" });
    expect(resolveShortcut(["?"])).toEqual({ type: "help" });
    expect(resolveShortcut(["g", "x"])).toBeNull();
    expect(resolveShortcut(["x"])).toBeNull();
  });

  it("ignores non-elements as typing targets", () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget({} as EventTarget)).toBe(false);
  });
});

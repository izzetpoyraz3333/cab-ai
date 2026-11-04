import { describe, expect, it } from "vitest";
import { showcaseScene } from "@/config/showcase-scene";
import { appendDictation } from "@/components/forms/dictate-button";
import { sceneOutputSchema } from "@/lib/validation/scene3d";

describe("home page 3D scene", () => {
  it("is a valid 3D Lab scene", () => expect(sceneOutputSchema.safeParse(showcaseScene).success).toBe(true));
});

describe("dictation", () => {
  it("appends with a single space and ignores empty results", () => {
    expect(appendDictation("", " hello ")).toBe("hello");
    expect(appendDictation("A coffee brand  ", "for runners")).toBe("A coffee brand for runners");
    expect(appendDictation("Keep", "   ")).toBe("Keep");
  });
});

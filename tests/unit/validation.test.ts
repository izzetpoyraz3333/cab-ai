import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { campaignInputSchema, campaignOutputSchema } from "@/lib/validation/campaign";
import { brandSchema, contactSchema } from "@/lib/validation/entities";
import { visualInputSchema } from "@/lib/validation/visual";

const validBrief = {
  name: "Spring launch",
  objective: "launch",
  platform: "instagram",
  audience: "Urban commuters",
  product: "Foldable e-bike",
  message: "Skip traffic",
};

describe("campaign input", () => {
  it("applies defaults and drops empty optional fields", () => {
    const parsed = campaignInputSchema.parse({ ...validBrief, keywords: "  ", brandId: "" });
    expect(parsed).toMatchObject({ language: "English", tone: "Professional", variations: 3 });
    expect(parsed.keywords).toBeUndefined();
    expect(parsed.brandId).toBeUndefined();
  });

  it("rejects unknown objectives, platforms and oversized input", () => {
    expect(campaignInputSchema.safeParse({ ...validBrief, objective: "world_domination" }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...validBrief, platform: "myspace" }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...validBrief, product: "x".repeat(601) }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...validBrief, brandId: "not-a-uuid" }).success).toBe(false);
  });

  it("bounds the variation count", () => {
    expect(campaignInputSchema.safeParse({ ...validBrief, variations: 50 }).success).toBe(false);
    expect(campaignInputSchema.parse({ ...validBrief, variations: "4" }).variations).toBe(4);
  });
});

describe("campaign output (model JSON is never trusted)", () => {
  const good = {
    summary: "s",
    concept: { name: "n", description: "d" },
    headlines: ["a", "b"],
    primaryTexts: ["a", "b"],
    callsToAction: ["Buy"],
    audienceMessaging: [{ segment: "s", message: "m" }],
    platformAdaptations: [{ platform: "Instagram", copy: "c", notes: "" }],
    creativeDirection: { visualStyle: "v", imageIdeas: ["i"], colorNotes: "" },
    hashtags: [],
  };
  it("accepts a well-formed result", () => {
    expect(campaignOutputSchema.safeParse(good).success).toBe(true);
  });
  it("rejects missing sections, wrong types and runaway lengths", () => {
    expect(campaignOutputSchema.safeParse({ ...good, headlines: ["only one"] }).success).toBe(false);
    expect(campaignOutputSchema.safeParse({ ...good, concept: "string" }).success).toBe(false);
    expect(campaignOutputSchema.safeParse({ ...good, headlines: Array(20).fill("h") }).success).toBe(false);
    expect(campaignOutputSchema.safeParse({ ...good, summary: "x".repeat(5000) }).success).toBe(false);
  });
});

describe("brand profile", () => {
  it("normalises colours and phrase lists", () => {
    const parsed = brandSchema.parse({
      name: "Acme",
      brandColors: "#8B5CF6, #0ea5e9 #8B5CF6",
      preferredPhrases: "fast\nreliable, fast",
      websiteUrl: "",
    });
    expect(parsed.brandColors).toEqual(["#8B5CF6", "#0ea5e9"]);
    expect(parsed.preferredPhrases).toEqual(["fast", "reliable"]);
    expect(parsed.websiteUrl).toBeNull();
  });
  it("rejects invalid colours and non-http URLs", () => {
    expect(brandSchema.safeParse({ name: "A", brandColors: "purple" }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "A", websiteUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "A", websiteUrl: "ftp://files.example" }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "A", websiteUrl: "https://acme.example" }).success).toBe(true);
  });
});

describe("auth", () => {
  it("normalises email and enforces password rules", () => {
    expect(loginSchema.parse({ email: "  Me@Example.COM ", password: "x" }).email).toBe("me@example.com");
    expect(registerSchema.safeParse({ displayName: "A", email: "a@b.co", password: "short1" }).success).toBe(false);
    expect(registerSchema.safeParse({ displayName: "A", email: "a@b.co", password: "longenough" }).success).toBe(false);
    expect(registerSchema.safeParse({ displayName: "A", email: "a@b.co", password: "longenough1" }).success).toBe(true);
  });
  it("requires matching passwords on reset", () => {
    const r = resetPasswordSchema.safeParse({ password: "abcdefg1", confirmPassword: "abcdefg2" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(["confirmPassword"]);
  });
});

describe("visual lab + contact", () => {
  it("treats empty selects as unset", () => {
    const v = visualInputSchema.parse({ description: "A cup of coffee on a table", style: "Cinematic", aspectRatio: "16:9", platform: "", lighting: "" });
    expect(v.platform).toBeUndefined();
    expect(v.lighting).toBeUndefined();
  });
  it("validates contact messages", () => {
    expect(contactSchema.safeParse({ name: "Eve", email: "nope", message: "Hello there team" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "Eve", email: "eve@example.com", message: "short" }).success).toBe(false);
  });
});

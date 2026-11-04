import { z } from "zod";

/** The home-page demo brief: four fields, a few platforms, no account needed. */
export const DEMO_PLATFORMS = ["instagram", "linkedin", "x", "tiktok"] as const;

export const demoInputSchema = z.object({
  product: z.string().trim().min(3, "v.product").max(200, "v.max:200"),
  audience: z.string().trim().min(3, "v.audience").max(200, "v.max:200"),
  platform: z.enum(DEMO_PLATFORMS, { error: "v.platform" }),
  language: z.enum(["English", "Turkish"]).default("English"),
  captchaToken: z.string().max(4096).optional(),
});

export type DemoInput = z.input<typeof demoInputSchema>;

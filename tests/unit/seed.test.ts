import { describe, expect, it } from "vitest";
import { E2E_USERS } from "../e2e/support/users.mjs";
import { campaignOutputSchema } from "@/lib/validation/campaign";
import { sceneOutputSchema } from "@/lib/validation/scene3d";

/* The E2E seed must stay valid, or the pages that render it would silently show nothing. */
describe("E2E seed assets", () => {
  const assets = Object.values(E2E_USERS).flatMap((u) => ("assets" in u ? (u.assets ?? []) : []));
  it.each(assets.map((a) => [a.title, a] as const))("%s matches its schema", (_title, a) => {
    if (a.type === "campaign") expect(campaignOutputSchema.safeParse(a.content).success).toBe(true);
    if (a.type === "scene_3d") expect(sceneOutputSchema.safeParse(a.content).success).toBe(true);
  });
});

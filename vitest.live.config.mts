import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";

/** Live AI tests: real network calls with the keys from .env.local. Run with `npm run test:live`. */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/live/**/*.live.test.ts"],
    environment: "node",
    env: loadEnv("development", process.cwd(), ""),
    testTimeout: 150_000,
    // One request at a time: the free tier rate-limits bursts.
    fileParallelism: false,
  },
});

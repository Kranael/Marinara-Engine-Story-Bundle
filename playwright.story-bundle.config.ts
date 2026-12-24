import { defineConfig } from "@playwright/test";
import base from "./playwright.config.js";

// The Story Bundle suites live under tests/ (`pnpm regression:story-bundle`). They share the servers, projects and
// browser setup of the Engine's own config, which stays untouched because scripts/e2e-shard.mjs deals its e2e/ specs.
export default defineConfig(base, {
  testDir: "./tests",
  testMatch: "**/*.test.ts",
});

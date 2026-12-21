import { defineConfig } from "vitest/config";

// A service joins `npm test` by having its own vitest.config.ts.
export default defineConfig({ test: { projects: ["services/*/vitest.config.ts"] } });

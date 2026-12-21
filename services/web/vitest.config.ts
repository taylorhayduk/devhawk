import { defineConfig } from "vitest/config";

// The API's setup gives these tests the same emulators.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["../api/test/setup.ts"],
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});

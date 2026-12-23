import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup.ts"],
    environment: "node",
    // Integration tests run many requests on one shared in-memory MongoDB: the
    // 5s default fails them on a busy laptop. A real hang still fails.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

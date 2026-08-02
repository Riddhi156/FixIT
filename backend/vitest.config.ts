import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Tests share one Postgres database and truncate between files, so they must
    // not run concurrently.
    fileParallelism: false,
    sequence: { concurrent: false },
    globalSetup: ["./tests/globalSetup.ts"],
    setupFiles: ["./tests/setupEnv.ts"],
    include: ["tests/**/*.test.ts"],
    // The lifecycle test waits on real BullMQ delays.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: "test",
    },
  },
});

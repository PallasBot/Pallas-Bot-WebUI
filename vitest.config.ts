import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";
import CiTestSequencer from "./scripts/ci-test-sequencer.mjs";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    sequence: { sequencer: CiTestSequencer },
    setupFiles: ["./src/test/setup.ts"],
    include: ["tests/**/*.test.ts", "src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});

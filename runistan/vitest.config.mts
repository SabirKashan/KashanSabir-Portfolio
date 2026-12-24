import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": at("./src"),
      // "server-only" stops a build when a browser file imports it. Tests run on the server.
      "server-only": at("./tests/server-only.ts"),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});

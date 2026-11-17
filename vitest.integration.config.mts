import { defineConfig } from "vitest/config";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

// Integration tests read ONLY .env.test.local, so they can never pick up another
// project's keys from .env.local or .env.
const envFile = fileURLToPath(new URL("./.env.test.local", import.meta.url));
const env = existsSync(envFile)
  ? (parseEnv(readFileSync(envFile, "utf8")) as Record<string, string>)
  : {};

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    env,
    fileParallelism: false,
    testTimeout: 30000,
  },
});

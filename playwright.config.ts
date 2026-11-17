import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  projects: [
    {
      name: "chromium",
      testIgnore: /install-sw\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3000" },
    },
    {
      // Service worker enabled via NEXT_PUBLIC_ENABLE_SW on its own server/port.
      name: "sw",
      testMatch: /install-sw\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3100" },
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run dev -- -p 3100",
      env: { NEXT_PUBLIC_ENABLE_SW: "true", NEXT_DIST_DIR: ".next-sw" },
      url: "http://localhost:3100",
      reuseExistingServer: !process.env.CI,
    },
  ],
});

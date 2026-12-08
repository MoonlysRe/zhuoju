import { existsSync } from "node:fs";

import { defineConfig } from "@playwright/test";

const localChromePath =
  process.env.PLAYWRIGHT_CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const launchOptions = existsSync(localChromePath)
  ? { executablePath: localChromePath }
  : {};

export default defineConfig({
  testDir: "apps/web/tests",
  timeout: 45_000,
  expect: {
    timeout: 10_000
  },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions,
    serviceWorkers: "allow",
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  },
  webServer: [
    {
      command:
        "pnpm --filter @zhuoju/web exec vite preview --host 127.0.0.1 --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 45_000
    },
    {
      // The browser suite talks to a real API; without it the vite preview
      // proxy answers `/v1/similarity` with 502 and every request that happens
      // to touch the corpus fails for the wrong reason.
      command: "node scripts/start_e2e_api.mjs",
      url: "http://127.0.0.1:8000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000
    }
  ]
});

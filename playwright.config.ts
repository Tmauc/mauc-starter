import { defineConfig } from "@playwright/test";

const CHROMIUM_EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_PATH;
const PORT = process.env.E2E_PORT ?? "4321";
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `ASTRO_TELEMETRY_DISABLED=1 ./node_modules/.bin/astro dev --ignore-lock --host 127.0.0.1 --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
  use: {
    baseURL: BASE_URL,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0",
    trace: "on-first-retry",
    ...(CHROMIUM_EXECUTABLE ? { launchOptions: { executablePath: CHROMIUM_EXECUTABLE } } : {}),
  },
  projects: [
    {
      name: "desktop",
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
    {
      name: "ultrawide",
      use: { viewport: { width: 2560, height: 1440 } },
    },
  ],
});

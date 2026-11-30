import { defineConfig, devices } from "@playwright/test";

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    // Test-only defaults so `npm run test:e2e` works without a local .env:
    // the session secret must match tests/e2e/admin-writing-helpers.ts, and a
    // placeholder Google client ID makes the Google Sign-In button render.
    env: {
      AUTH_SESSION_SECRET:
        process.env.AUTH_SESSION_SECRET ||
        "34JICjBs7nQVpB7JJM3WjxMof8fZ6nVUdP2LbQXUA3w",
      GOOGLE_CLIENT_ID:
        process.env.GOOGLE_CLIENT_ID ||
        "e2e-placeholder.apps.googleusercontent.com",
    },
  },
});

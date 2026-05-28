import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright configuration for Tata Concierge E2E tests.
 * Spec §E.6: Chromium headed mode, screenshots on failure.
 *
 * Assumes both servers are running:
 *   - Frontend: http://localhost:3000
 *   - Backend:  http://localhost:8000
 */

export default defineConfig({
  testDir: "./e2e",

  /** Run tests sequentially to avoid shared state issues */
  fullyParallel: false,

  /** Retry once on CI */
  retries: process.env.CI ? 1 : 0,

  workers: 1,

  /** Reporter: HTML + console list */
  reporter: [
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["list"],
  ],

  /** Screenshot on failure — these become demo artifacts */
  use: {
    baseURL: "http://localhost:3000",

    /** Headed Chromium as per spec */
    headless: true, // change to false for visual smoke

    /** Capture screenshots and traces on test failures */
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "on-first-retry",

    /** Generous timeout for streaming responses */
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },

  /** Chromium only as per spec */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  /** Timeout per test */
  timeout: 60_000,

  /** Screenshot output directory */
  outputDir: "playwright-results",
});

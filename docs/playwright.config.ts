import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 1 : 0,
  reporter: "html",
  use: {
    baseURL: "http://localhost:4322",
    trace: "on-first-retry",
  },
  // Raster supports and tests the current stable Chromium, WebKit and Firefox (#228).
  // The pull request tier runs chromium only (`pnpm test:e2e`); the full tier runs all
  // three (`pnpm test:e2e:full`, and the "Other browsers" job on pull requests into main).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
  webServer: {
    // --ignore-lock keeps the server in the foreground: when Astro detects an
    // AI agent it otherwise starts it in the background and exits at once,
    // which Playwright reads as the server dying.
    command: "pnpm exec astro preview --port 4322 --ignore-lock",
    url: "http://localhost:4322",
    reuseExistingServer: !process.env["CI"],
  },
});

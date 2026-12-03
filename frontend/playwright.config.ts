import { defineConfig, devices } from '@playwright/test'

/**
 * Minimal UI e2e against local Nuxt (api mode) + Adonis.
 * Start both servers before running: `npx playwright test`
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    locale: 'fa-IR',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], locale: 'fa-IR' } }],
})

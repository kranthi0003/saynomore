import { defineConfig, devices } from '@playwright/test';

// DEMO_URL: where the Pages site is served (defaults to a local preview of the built site).
// APP_URL: a fresh self-hosted instance (e.g. `docker compose up`). The app spec is skipped without it.
const demoUrl = process.env.DEMO_URL ?? 'http://localhost:4319/';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: process.env.DEMO_URL
    ? undefined
    : { command: 'npm run build:pages && npx vite preview --port 4319 --strictPort', cwd: 'packages/site', url: demoUrl, reuseExistingServer: false, timeout: 120_000 },
  metadata: { demoUrl },
});

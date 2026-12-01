import { defineConfig } from '@playwright/test';

// Uses the Microsoft Edge that ships with Windows, so no browser download is needed.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174/',
    channel: 'msedge',
    locale: 'en-US', // language "Automatic" follows the browser; the German spec overrides this
    viewport: { width: 1200, height: 860 },
    acceptDownloads: true,
  },
  webServer: {
    command: 'npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174/',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});

import { defineConfig, devices } from '@playwright/test';

// The app is tested as built for production (vite build + vite preview), with the
// same base path the deploy uses, so the E2E run exercises what actually goes live.
const basePath = process.env.BASE_PATH ?? '/';
const port = 4174;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a flaky quiz is a bug we want to see, not hide
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}${basePath}`,
    // Recording every test made the suite three times slower and caused timeouts.
    // To debug a failure, rerun it with: pnpm test:e2e --trace on
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // iPhone-sized viewport with touch, run in Chromium (no WebKit download needed).
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}${basePath}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

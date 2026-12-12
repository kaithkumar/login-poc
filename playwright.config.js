const { defineConfig, devices } = require('@playwright/test');

// All run-specific values come from environment variables, never from code.
module.exports = defineConfig({
  testDir: './tests',
  timeout: 120_000,
  // One action that cannot find its element fails in 4s, not after the whole test timeout.
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'https://amazon.ai',
    headless: false,
    // Some sites (Myntra, for one) drop headless/bundled Chromium, so use installed Chrome, headed, without HTTP2.
    channel: 'chrome',
    launchOptions: { args: ['--disable-http2'] },
    actionTimeout: 4_000,
    navigationTimeout: 45_000,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

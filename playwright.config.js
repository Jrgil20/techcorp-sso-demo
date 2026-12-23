'use strict';

const { defineConfig } = require('@playwright/test');

const app1Url = (process.env.E2E_APP1_URL || 'http://localhost:3000').replace(/\/$/, '');
const app2Url = (process.env.E2E_APP2_URL || 'http://localhost:4000').replace(/\/$/, '');
const useExternalServers = process.env.E2E_EXTERNAL_SERVERS === '1';

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 90000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]] : 'list',
  outputDir: 'test-results',
  use: {
    baseURL: app1Url,
    viewport: { width: 1280, height: 900 },
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
    video: 'off'
  },
  webServer: useExternalServers
    ? undefined
    : [
        {
          command: 'pnpm app1',
          url: app1Url,
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
          env: {
            ...process.env,
            PORT: new URL(app1Url).port || '80',
            OTHER_APP_URL: app2Url
          }
        },
        {
          command: 'pnpm app2',
          url: app2Url,
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
          env: {
            ...process.env,
            PORT: new URL(app2Url).port || '80',
            OTHER_APP_URL: app1Url
          }
        }
      ]
});

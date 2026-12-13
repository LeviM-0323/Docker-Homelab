import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: 'list',
  expect: {
    timeout: 3000,
  },
  timeout: 10000,
  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:4173',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
});

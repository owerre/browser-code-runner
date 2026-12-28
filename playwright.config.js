import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  timeout: 60_000,
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'node serve.js', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
});

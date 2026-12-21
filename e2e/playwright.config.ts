import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { e2eEnv } from './helpers/env';

const E2E_ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(E2E_ROOT, '..');

export default defineConfig({
  testDir: './specs',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './fixtures/global-setup.ts',
  use: {
    baseURL: e2eEnv.baseUrl,
    locale: e2eEnv.locale,
    timezoneId: 'America/Sao_Paulo',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm exec tsx src/server.ts',
      cwd: path.join(REPO_ROOT, 'backend'),
      url: `${e2eEnv.backendUrl}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: e2eEnv.backendPort,
        CORS_ORIGIN: e2eEnv.baseUrl,
        APP_BASE_URL: e2eEnv.baseUrl,
        TRUST_PROXY: 'false',
        DATABASE_URL: e2eEnv.dbUrl,
        SESSION_SECRET: e2eEnv.sessionSecret,
        DISABLE_RATE_LIMIT: 'true',
        GOOGLE_CLIENT_ID: '',
        EMAIL_USERNAME: '',
        EMAIL_PASSWORD: '',
      },
    },
    {
      command: `pnpm exec vite --port ${e2eEnv.frontendPort} --strictPort`,
      cwd: path.join(REPO_ROOT, 'frontend'),
      url: e2eEnv.baseUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_API_PROXY_TARGET: e2eEnv.backendUrl,
      },
    },
  ],
});

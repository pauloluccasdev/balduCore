import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  testMatch:
    process.env.E2E_UI_REVIEW === 'true'
      ? '**/design-system.spec.ts'
      : process.env.E2E_GARMIN_PERSONAL === 'true'
        ? '**/personal-garmin.spec.ts'
        : '**/local-auth.spec.ts',
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3102',
    browserName: 'chromium',
    trace: 'off',
  },
  // Não gravar trace de telas que recebem senhas.
  webServer: [
    {
      command: 'pnpm --filter @balducore/api test:e2e:server',
      env: {
        E2E_AUTH_MODE:
          process.env.E2E_UI_REVIEW === 'true' ||
          process.env.E2E_GARMIN_PERSONAL === 'true'
            ? 'personal'
            : 'local',
      },
      url: 'http://127.0.0.1:3001/health',
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @balducore/web start --port 3102',
      env: { NODE_ENV: 'production' },
      url: 'http://127.0.0.1:3102/login',
      reuseExistingServer: false,
    },
  ],
});

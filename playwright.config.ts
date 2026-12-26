import { defineConfig, devices } from '@playwright/test';

const port = process.env.PORT ?? '5173';
const address = `http://localhost:${port}`;

/** Made up. With it a test can be the owner of Bolbo, but only on this computer. */
export const ADMIN_KEY = 'the-owner-in-a-test';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/enough-money.ts',
  use: {
    ...devices['Pixel 7'],
    baseURL: address,
    permissions: ['microphone'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  // `cf dev` never exits when Playwright stops it, so start Vite directly.
  webServer: {
    command: `npx vite --strictPort --port ${port}`,
    url: address,
    reuseExistingServer: false,
    env: { ADMIN_KEY },
  },
});

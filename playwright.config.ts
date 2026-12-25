import { defineConfig, devices } from '@playwright/test';

const address = 'http://localhost:5173';

export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    ...devices['Pixel 7'],
    baseURL: address,
    permissions: ['microphone'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  // `cf dev` never exits when Playwright stops it, so start Vite directly.
  webServer: { command: 'npx vite --strictPort', url: address, reuseExistingServer: false },
});

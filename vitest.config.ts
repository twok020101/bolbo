import { readFile } from 'node:fs/promises';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Tests run inside a local copy of the Worker, with a real D1 and R2 and no internet.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      config: true,
      miniflare: {
        bindings: {
          // Whatever the live app uses, tests never pay.
          AI: 'fake',
          MIGRATIONS: await readD1Migrations('./migrations'),
          ADMIN_KEY: 'test-admin',
          JUDGE_CODE: 'test-judge',
        },
        // The plugin leaves static files out, and worker/routes/pages.ts needs this one.
        serviceBindings: { ASSETS: async () => new Response(await readFile('index.html')) },
        outboundService: () => {
          throw new Error('Tests must not use the internet');
        },
      },
    })),
  ],
  test: { include: ['tests/unit/**/*.test.ts', 'tests/worker/**/*.test.ts'] },
});

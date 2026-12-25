import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Tests run inside a local copy of the Worker, with a real D1 and R2 and no internet.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      config: true,
      miniflare: {
        bindings: { MIGRATIONS: await readD1Migrations('./migrations') },
        outboundService: () => {
          throw new Error('Tests must not use the internet');
        },
      },
    })),
  ],
  test: { include: ['tests/unit/**/*.test.ts', 'tests/worker/**/*.test.ts'] },
});

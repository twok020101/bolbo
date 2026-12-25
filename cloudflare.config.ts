import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

// Everything Bolbo owns on Cloudflare has a name that starts with "bolbo". Never touch anything else there.
export default defineConfig({
  worker: {
    name: 'bolbo',
    entrypoint,
    compatibilityDate: '2026-12-17',
    workersDev: true,
    triggers: [triggers.scheduled({ schedule: '17 * * * *' })],
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*', '/t/*'] },
    env: {
      // 'fake' answers from worker/paid/fake.ts and costs nothing. 'real' needs both keys.
      AI: bindings.text('fake'),
      DB: bindings.d1({ name: 'bolbo-db' }),
      MEDIA: bindings.r2({ name: 'bolbo-media' }),
    },
  },
});

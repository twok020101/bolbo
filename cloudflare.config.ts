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
    // Cloudflare's own line for each request holds the full address, and an address can be a private link.
    observability: { logs: { enabled: true, invocationLogs: false } },
    env: {
      // 'fake' answers from worker/paid/fake.ts and costs nothing. 'real' needs both keys.
      AI: bindings.text('fake'),
      DB: bindings.d1({ name: 'bolbo-db' }),
      MEDIA: bindings.r2({ name: 'bolbo-media' }),
      ASSETS: bindings.assets(),
      VERSION: bindings.versionMetadata(),
      // Requests a minute from one network. The numbers must differ from those of every other project in the account.
      NEW_PEOPLE: bindings.rateLimit({ namespace: '26122501', simple: { limit: 30, period: 60 } }),
      UPLOADS: bindings.rateLimit({ namespace: '26122502', simple: { limit: 120, period: 60 } }),
      TAPS: bindings.rateLimit({ namespace: '26122503', simple: { limit: 60, period: 60 } }),
    },
  },
});

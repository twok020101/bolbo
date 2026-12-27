import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

/** 'fake' makes up its answers in worker/paid/fake.ts and costs nothing. Tests and `npm run dev` always use it. */
const AI = 'real' as 'fake' | 'real';

/** Cloudflare keeps the values. It refuses a deploy while one of them has never been set. */
const keys = {
  SARVAM_API_KEY: bindings.secret(),
  OPENROUTER_API_KEY: bindings.secret(),
  ADMIN_KEY: bindings.secret(),
  JUDGE_CODE: bindings.secret(),
};

// Everything Bolbo owns on Cloudflare has a name that starts with "bolbo". Never touch anything else there.
export default defineConfig({
  worker: {
    name: 'bolbo',
    entrypoint,
    compatibilityDate: '2026-12-17',
    workersDev: true,
    triggers: [triggers.scheduled({ schedule: '17 * * * *' })],
    // The database is in Singapore and each step asks it several things in turn, so the Worker runs next to it.
    placement: { region: 'aws:ap-southeast-1' },
    // An address without a file goes to the Worker: see worker/routes/pages.ts.
    assets: { notFoundHandling: 'none', runWorkerFirst: ['/api/*', '/t/*'] },
    // Cloudflare's own line for each request holds the full address, and an address can be a private link.
    observability: { logs: { enabled: true, invocationLogs: false } },
    env: {
      AI: bindings.text(AI),
      ...(AI === 'real' ? keys : {}),
      DB: bindings.d1({ name: 'bolbo-db' }),
      MEDIA: bindings.r2({ name: 'bolbo-media' }),
      ASSETS: bindings.assets(),
      VERSION: bindings.versionMetadata(),
      // Requests a minute from one network. The numbers must differ from those of every other project in the account.
      NEW_PEOPLE: bindings.rateLimit({ namespace: '26122501', simple: { limit: 30, period: 60 } }),
      UPLOADS: bindings.rateLimit({ namespace: '26122502', simple: { limit: 120, period: 60 } }),
      TAPS: bindings.rateLimit({ namespace: '26122503', simple: { limit: 60, period: 60 } }),
      TRANSLATIONS: bindings.rateLimit({ namespace: '26122504', simple: { limit: 30, period: 60 } }),
      NEW_BOOKS: bindings.rateLimit({ namespace: '26122505', simple: { limit: 10, period: 60 } }),
      CHAPTERS: bindings.rateLimit({ namespace: '26122506', simple: { limit: 600, period: 60 } }),
      WATCHED: bindings.rateLimit({ namespace: '26122507', simple: { limit: 600, period: 60 } }),
      TALKS: bindings.rateLimit({ namespace: '26122508', simple: { limit: 60, period: 60 } }),
      LISTENING: bindings.rateLimit({ namespace: '26122509', simple: { limit: 120, period: 60 } }),
    },
  },
});

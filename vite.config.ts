import { execFileSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { bindings } from 'cf/config';
import { defineConfig } from 'vite';

/** Only for this computer: `cf` knows a database by its id, and the real one gets its own from Cloudflare. */
const LOCAL_DB = '00000000-0000-4000-8000-000000000001';

/** Adds any new tables to the local database, so that `npm run dev` is all it takes to start. */
function localDatabase() {
  execFileSync('npx', ['cf', 'd1', 'migrations', 'apply', LOCAL_DB, '--local', '--quiet']);
  return bindings.d1({ name: 'bolbo-db', id: LOCAL_DB });
}

export default defineConfig(({ command, isPreview }) => ({
  plugins: [
    preact(),
    cloudflare({
      config: (loaded) => {
        if (command === 'build' || isPreview) return loaded;
        const { worker } = loaded;
        // The limits on spending live in the real database, so nothing here may pay, even with keys in .env.
        const env = { ...worker.env, DB: localDatabase(), AI: bindings.text('fake') };
        return { ...loaded, worker: { ...worker, env } };
      },
    }),
  ],
  // Used only inside a web worker, so Vite would find it late and reload the page in the middle of a recording.
  optimizeDeps: { include: ['wasm-media-encoders'] },
  build: { target: 'es2022', sourcemap: true },
}));

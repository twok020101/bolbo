import { execFileSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { bindings } from 'cf/config';
import { defineConfig, type Plugin } from 'vite';

/** Only for this computer: `cf` knows a database by its id, and the real one gets its own from Cloudflare. */
const LOCAL_DB = '00000000-0000-4000-8000-000000000001';

/** Adds any new tables to the local database, so that `npm run dev` is all it takes to start. */
function localDatabase() {
  execFileSync('npx', ['cf', 'd1', 'migrations', 'apply', LOCAL_DB, '--local', '--quiet']);
  return bindings.d1({ name: 'bolbo-db', id: LOCAL_DB });
}

/**
 * Moves the stylesheets to the end of the page. In its head they would hold back the first paint, and index.html brings
 * all that one needs. The app still waits for them, because scripts run after every stylesheet in the page.
 */
const stylesLast: Plugin = {
  name: 'styles-last',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(page) {
      const styles = page.match(/<link rel="stylesheet".*?>/g) ?? [];
      return styles
        .reduce((rest, link) => rest.replace(link, ''), page)
        .replace('</body>', `${styles.join('')}</body>`);
    },
  },
};

export default defineConfig(({ command, isPreview }) => ({
  plugins: [
    preact(),
    stylesLast,
    cloudflare({
      config: (loaded) => {
        if (command === 'build' || isPreview) return loaded;
        const { worker } = loaded;
        // The limits on spending live in the real database, so nothing here may pay, even with keys in .env.
        const { ADMIN_KEY } = process.env; // from playwright.config.ts. Vite doesn't put what is in .env here.
        const env = {
          ...worker.env,
          DB: localDatabase(),
          AI: bindings.text('fake'),
          ...(ADMIN_KEY && { ADMIN_KEY: bindings.text(ADMIN_KEY) }),
        };
        return { ...loaded, worker: { ...worker, env } };
      },
    }),
  ],
  // Used only inside a web worker, so Vite would find it late and reload the page in the middle of a recording.
  optimizeDeps: { include: ['wasm-media-encoders'] },
  build: { target: 'es2022', sourcemap: true },
}));

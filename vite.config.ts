import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [preact(), cloudflare()],
  // Used only inside a web worker, so Vite would find it late and reload the page in the middle of a recording.
  optimizeDeps: { include: ['wasm-media-encoders'] },
  build: { target: 'es2022', sourcemap: true },
});

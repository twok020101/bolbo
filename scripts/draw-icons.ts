// Draws the home-screen icons in public/icons from the brand's own icon: `node scripts/draw-icons.ts`.
// One picture serves every shape a phone cuts: the mark stays inside the middle 80%, and the yellow goes to the edges.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const icon = readFileSync('web/design/brand/bolbo-icon.svg', 'utf8');
const sizes = { 'icon-192': 192, 'icon-512': 512, 'apple-touch-icon': 180 };

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
for (const [name, size] of Object.entries(sizes)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>body { margin: 0 } svg { display: block; width: 100vw; height: 100vh }</style>${icon}`,
  );
  await page.screenshot({ path: `public/icons/${name}.png` });
}
await browser.close();

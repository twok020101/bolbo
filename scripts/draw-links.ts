// Draws what WhatsApp, X and others show for a link, from the puppet stage: one picture for each part of a short story,
// one for a book with many chapters, and one for Bolbo. Start the app with `npm run dev`, then: `node scripts/draw-links.ts http://localhost:5173`.
// With a book's name after the address, it draws only that book.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { readBook } from './book-files.ts';

const [address = 'http://localhost:5173', only] = process.argv.slice(2);

/** The scene that says most about each part, and has nothing in the sky where the title is. It may be from a later part. */
const SCENES: Record<string, Record<number, string>> = {
  alice: { 101: 'rabbit' },
  'bade-bhai-sahab': { 1: 'scolding', 2: 'bump', 3: 'older' },
  'bade-bhai-sahab-original': { 101: 'study', 102: 'passed', 103: 'caught' },
  'do-bailon-ki-katha': { 101: 'scene_4', 102: 'scene_4', 103: 'scene_4', 104: 'scene_3', 105: 'scene_3' },
  'hungry-stones': { 101: 'scene_1' },
  'indian-fairy-tales': { 101: 'scene_4' },
  'jungle-book': { 101: '108/scene_2' },
  kabuliwala: { 1: 'elephant', 2: 'street', 3: 'bride' },
  nasha: { 101: 'scene_1', 102: 'scene_2', 103: 'scene_2', 104: 'scene_1' },
  'poos-ki-raat': { 101: 'scene_4', 102: 'scene_4', 103: 'scene_3' },
  'shatranj-ke-khiladi': { 101: 'game', 102: 'quarrels', 103: 'army', 104: 'move' },
  'sherlock-holmes': { 101: 'woman' },
  'time-machine': { 101: 'cube' },
};

const wordmark = (file: string) =>
  `data:image/svg+xml;base64,${readFileSync(`web/design/brand/${file}.svg`).toString('base64')}`;

/** Large enough to be read when the picture is as small as a stamp, and in the middle, where some cut a square. */
const STYLE = `
  .stage-lab { position: fixed; inset: 0; height: auto; margin: 0 }
  .b-cap, .b-play { display: none !important }
  .on-link { position: fixed; inset: 0; z-index: 9; display: grid; justify-items: center; align-content: space-between;
    padding: 40px 48px 20px; text-align: center; color: var(--ink); font: 800 70px / 1.3 var(--font-ui) }
  .on-link small { display: block; font-size: 32px }
  .on-link img { height: 64px }
  .on-link .big { height: 90px; margin-top: 8px }`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

async function draw(name: string, story: string, film: string, top: string) {
  await page.goto(`${address}/lab/stage?story=${story}&film=${film}&bare&posed`);
  await page.locator('.video[data-ready]').waitFor();
  await page.addStyleTag({ content: STYLE });
  // By then everyone has come and looks at each other. We made the moves for this story by hand, so its time is another.
  const at = story.startsWith('bade-bhai-sahab') ? 4 : 5;
  await page.evaluate((seconds) => {
    (window as unknown as { player: { seek(seconds: number): void } }).player.seek(seconds);
  }, at);
  await page.evaluate((html) => {
    const over = document.createElement('div');
    over.className = 'on-link';
    over.innerHTML = html;
    document.body.append(over);
    return document.fonts.ready;
  }, top);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `public/links/${name}.jpg`, type: 'jpeg', quality: 84 });
}

mkdirSync('public/links', { recursive: true });
if (!only)
  await draw(
    'bolbo',
    'bade-bhai-sahab',
    '2/bump',
    `<div>
      <img class="big" src="${wordmark('bolbo-wordmark')}">
      <small>पढ़िए, सुनाइए, देखिए</small><small>Read, tell, watch</small>
    </div>`,
  );
for (const [story, scenes] of Object.entries(SCENES)) {
  if (only && story !== only) continue;
  const title = readBook(story)?.title;
  if (!title) throw new Error(`There is no book ${story}.`);
  for (const [part, scene] of Object.entries(scenes))
    await draw(
      `${story}-${part}`,
      story,
      scene.includes('/') ? scene : `${part}/${scene}`,
      `<div>${title.hi}<small>${title.en}</small></div><img src="${wordmark('bolbo-wordmark-white')}">`,
    );
}
await browser.close();

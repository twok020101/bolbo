import { expect, type Page, test } from '@playwright/test';
import { words } from '../../web/words.ts';

/** Someone photographs a page of a paper book, and reads it here. */

test.use({ locale: 'en-IN' });

const { paper } = words.en;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** What a camera would give: a page with grey lines on it. */
async function photo(page: Page, name: string) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [3000, 4000];
    const pen = canvas.getContext('2d');
    if (!pen) return [];
    pen.fillStyle = '#efe6d2';
    pen.fillRect(0, 0, 3000, 4000);
    pen.fillStyle = '#444';
    for (let y = 400; y < 3600; y += 110) pen.fillRect(300, y, 2400, 40);
    const file = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg'));
    return file ? [...new Uint8Array(await file.arrayBuffer())] : [];
  });
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(bytes) };
}

async function open(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
  });
  await page.goto('/books');
  await button(page, paper.enter).click();
  await expect(page.getByRole('heading', { name: paper.ask })).toBeVisible();
}
const camera = (page: Page) => page.locator('input[type=file]');
/** Takes the photo of page `n`, and waits until it is there. */
async function take(page: Page, n = 1) {
  await camera(page).setInputFiles(await photo(page, 'page.jpg'));
  await expect(page.getByRole('img', { name: paper.page(n) })).toBeVisible();
}

test('two pages of a paper book become a book to read', async ({ page }) => {
  const sent: number[] = [];
  page.on('request', (asked) => {
    if (asked.url().includes('/api/paper/')) sent.push(asked.postDataBuffer()?.length ?? 0);
  });
  await open(page);
  await take(page);
  await take(page, 2);
  expect(sent).toHaveLength(0);

  await button(page, paper.read).click();
  await expect(page.getByRole('dialog')).toContainText('8 days');
  await button(page, paper.agree.yes).click();
  await expect(page).toHaveURL(/\/read\/u_[0-9a-f]{32}\/101$/);
  expect(sent).toHaveLength(2);
  expect(Math.max(...sent)).toBeLessThan(1_500_000);
  await expect(page.locator('.b-words').first()).toContainText('left the house');
  await page.goto('/books');
  await expect(page.getByRole('button', { name: /The Lamp/ }).first()).toBeVisible();
});

test('nothing is sent before they agree, and a page can be taken away', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/paper/**', (route) => {
    sent++;
    return route.continue();
  });
  await open(page);
  await take(page);
  await button(page, paper.read).click();
  await button(page, paper.agree.no).click();
  await button(page, paper.remove(1)).click();
  await expect(button(page, paper.take)).toBeVisible();
  expect(sent).toBe(0);
});

test('a page without words is named, and the others are not read again', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/paper/**', (route) => {
    sent++;
    return sent === 2 ? route.fulfill({ json: { lines: [] } }) : route.continue();
  });
  await open(page);
  await take(page);
  await take(page, 2);
  await button(page, paper.read).click();
  await button(page, paper.agree.yes).click();
  await expect(page.getByRole('alert')).toHaveText(paper.noWords(2));
  await button(page, paper.remove(2)).click();
  await button(page, paper.read).click();
  await expect(page).toHaveURL(/\/read\/u_/);
  expect(sent).toBe(2);
});

test('a file that is no photo is refused', async ({ page }) => {
  await open(page);
  const file = { name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no photo') };
  await camera(page).setInputFiles(file);
  await expect(page.getByRole('alert')).toHaveText(paper.noPhoto);
});

for (const [width, height] of [
  [197, 330],
  [320, 568],
  [1280, 760],
] as const) {
  test(`everything can be reached at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await take(page);
    for (const name of [paper.remove(1), paper.more, paper.read]) {
      await button(page, name).scrollIntoViewIfNeeded();
      // A page scrolls by whole pixels, so half a pixel can be left out.
      await expect(button(page, name)).toBeInViewport({ ratio: 0.97 });
    }
    await expect(page.getByLabel(paper.language)).toHaveValue('en');
  });
}

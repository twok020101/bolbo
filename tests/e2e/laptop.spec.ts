import { CONSENT } from '../../shared/consent.ts';
import { words } from '../../web/words.ts';
import { makeEpub } from './made-up-book.ts';
import { speaking } from './made-up-voice.ts';
import { Person } from './person.ts';
import { expect, type Locator, type Page, test } from './test.ts';

/** What a laptop has and a phone doesn't: room beside things, a keyboard, and files to drop. The feed is in watch.spec.ts. */

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  launchOptions: { args: speaking({ talk: 6 }) },
  locale: 'en-IN',
});

const { shelf, tell, me, open: opening } = words.en;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function open(page: Page, path: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((consent) => {
    if (!localStorage.getItem('bolbo-lang')) localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-consent', consent);
  }, String(CONSENT));
  await page.goto(path);
}

/** Holds a file over the window, and lets go of it if `drop` says so. */
async function drag(page: Page, file: ReturnType<typeof makeEpub>, drop: boolean) {
  const files = await page.evaluateHandle(
    ({ name, type, data }) => {
      const held = new DataTransfer();
      const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
      held.items.add(new File([bytes], name, { type }));
      return held;
    },
    { name: file.name, type: file.mimeType, data: file.buffer.toString('base64') },
  );
  for (const type of ['dragenter', 'dragover', ...(drop ? ['drop'] : [])])
    await page.dispatchEvent('main, body', type, { dataTransfer: files });
}

test('the opening says what Bolbo is', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(opening.what)).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'English' }).click();
  await expect(button(page, opening.read)).toBeInViewport({ ratio: 1 });
});

for (const [width, height] of [
  [900, 600],
  [1440, 900],
  [2560, 1300],
] as const) {
  test(`nothing is wider than a window of ${width}`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    const person = await new Person(page.request, baseURL ?? '').join('Asha');
    await person.tell({ audience: 'family' });
    for (const path of ['/books', '/me', '/family', '/watch', '/tell/bade-bhai-sahab/1']) {
      await open(page, path);
      await expect(page.locator('.b-top')).toBeVisible();
      await expect(page.locator('.b-top')).toHaveCSS('height', '64px');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, path).toBeLessThanOrEqual(0);
      expect(await page.locator('.b-flap:visible').count(), path).toBeLessThanOrEqual(1);
    }
  });
}

test('the open book on the shelf shows the words where they stopped', async ({ page }) => {
  await open(page, '/books');
  await expect(page.locator('.b-now .peek')).toContainText('five years older than me');
});

test('bringing a book is beside the other books, with and without films above them', async ({ page }) => {
  const teller = { id: crypto.randomUUID(), name: 'Zoya' };
  let films = [{ teller, story: 'alice', parts: [101, 102] }];
  await page.route('**/api/feed/films', (route) => route.fulfill({ json: films }));
  const rowOf = async (what: Locator) => {
    const box = await what.boundingBox();
    return box ? [box.y, box.y + box.height] : [];
  };
  const isBeside = async () => {
    const [top = 0, bottom = 0] = await rowOf(page.getByRole('heading', { name: shelf.more }));
    const [from = 0, to = 0] = await rowOf(button(page, shelf.bring));
    return from < bottom && top < to;
  };
  await open(page, '/books');
  await expect(page.getByRole('heading', { name: words.en.film.shelf })).toBeVisible();
  await expect.poll(isBeside).toBe(true);
  films = [];
  await page.reload();
  await expect(page.getByRole('heading', { name: words.en.film.shelf })).toBeHidden();
  await expect.poll(isBeside).toBe(true);
});

test('a book from the computer can be dropped on the shelf', async ({ page }) => {
  const prose = '<p>The road went on, and nobody came.</p>'.repeat(30);
  const file = makeEpub({ 'a.xhtml': `<h1>The Road</h1>${prose}` }, { title: 'My Own Book' });
  await open(page, '/books');
  await expect(button(page, shelf.start)).toBeVisible();
  await drag(page, file, false);
  await expect(page.getByText(shelf.drop)).toBeVisible();
  await drag(page, file, true);
  await expect(page).toHaveURL(/\/read\/u_[0-9a-f]{32}\/101$/);
});

test('the space bar begins and ends the telling', async ({ page }) => {
  await open(page, '/tell/bade-bhai-sahab/1');
  await expect(page.getByText(tell.space)).toBeVisible();
  await page.keyboard.press(' ');
  await expect(button(page, tell.done)).toBeVisible();
  await page.waitForTimeout(5000);
  await page.keyboard.press(' ');
  await expect(page.getByRole('heading', { name: /What did you do when/ })).toBeVisible({ timeout: 20_000 });
});

test('the words speak of a computer to whoever has a mouse', async ({ page }) => {
  await open(page, '/books');
  await expect(page.getByText(shelf.stays.replace('phone', 'computer'))).toBeVisible();
});

test('without a story someone from the book waits for one', async ({ page }) => {
  await open(page, '/me');
  await expect(page.getByText(me.none)).toBeVisible();
  await expect(page.locator('.b-asker .b-actor')).toBeVisible();
});

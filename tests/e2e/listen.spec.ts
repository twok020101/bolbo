import { words } from '../../web/words.ts';
import { makeEpub } from './made-up-book.ts';
import { expect, type Page, test } from './test.ts';

const { read: say, trouble } = words.en;

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const saying = (page: Page) => page.locator('.b-book > .b-leaves > .b-spoken [data-colour="saying"]');
const said = (page: Page) => page.locator('.b-book > .b-leaves > .b-spoken [data-colour="said"]');
const onPage = (page: Page, n: number) =>
  expect(page.getByRole('img', { name: new RegExp(`^Page ${n} of`) })).toBeVisible();

async function open(page: Page, path: string) {
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
  });
  await page.goto(`/read/${path}`);
  await expect(page.getByRole('heading').first()).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
}

/** What the voice is asked to say, as block, sentence and letter. Every clip is only as long as its first hum. */
async function listenIn(page: Page): Promise<string[]> {
  const asked: string[] = [];
  let short: Buffer | undefined;
  await page.route('**/sections/*/aloud', async (route) => {
    const { block, sentence, letter } = route.request().postDataJSON();
    asked.push(`${block}.${sentence}.${letter}`);
    short ??= (await (await route.fetch()).body()).subarray(0, 432);
    await route.fulfill({ contentType: 'audio/mpeg', body: short });
  });
  return asked;
}

test('a voice reads, the word it says lights up, and the pages turn with it', async ({ page }) => {
  const asked = await listenIn(page);
  await open(page, 'alice/101');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  await expect(said(page).first()).toBeVisible();
  await onPage(page, 2);
  await onPage(page, 3);
  await expect(button(page, say.pause)).toBeVisible();
  // One after the other, and none twice.
  expect(asked.slice(0, 5)).toEqual(['0.0.0', '0.0.219', '0.0.251', '0.0.266', '1.0.0']);
  expect(new Set(asked).size).toBe(asked.length);
  // It ends where it is their turn.
  await expect(button(page, say.tellIt).first()).toBeInViewport({ ratio: 1, timeout: 30_000 });
  await expect(saying(page)).toHaveCount(0);
  expect(asked.every((place) => Number(place.split('.')[0]) < 8)).toBe(true);
});

test('it rests, and goes on from the same word, as fast as they like', async ({ page }) => {
  await open(page, 'alice/101');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  await button(page, say.pace(1)).click();
  await expect(button(page, say.pace(1.25))).toBeVisible();
  await button(page, say.pause).click();
  const place = () => saying(page).getAttribute('style');
  const before = await place();
  await page.waitForTimeout(600);
  expect(await place()).toBe(before);
  await button(page, say.listen).click();
  await expect.poll(place).not.toBe(before);

  // It is quiet once they leave.
  await page.locator('.b-reader-bar').getByRole('button', { name: words.en.places.books }).click();
  await expect(page).toHaveURL('/books');
  await page.goBack();
  await expect(button(page, say.listen)).toBeVisible();
  await expect(saying(page)).toHaveCount(0);
});

/** Where everything else on the line below the page begins. A name must not move it. */
const besideWho = (page: Page) =>
  page
    .locator('.b-foot')
    .evaluate((foot) =>
      [...foot.querySelectorAll('button, [role="status"]')].flatMap((part) =>
        part.checkVisibility({ visibilityProperty: true }) ? part.getBoundingClientRect().x : [],
      ),
    );

for (const [where, width, height] of [
  ['a phone', 412, 839],
  ['a phone on its side', 734, 330],
  ['a laptop', 1280, 800],
] as const)
  test(`everyone in the story has a voice, and their name stands below while they talk: ${where}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await listenIn(page);
    await open(page, 'shatranj-ke-khiladi/104');
    const who = page.locator('.b-listen .who');
    await button(page, say.listen).click();
    await expect(saying(page)).toHaveCount(1);
    // First the narrator, who needs no name.
    await expect(who).toHaveCount(0);
    const left = await besideWho(page);
    await expect(who).toHaveText('Mirza', { timeout: 15_000 });
    expect(await besideWho(page)).toEqual(left);
    await expect(who).toHaveText('Meer', { timeout: 15_000 });
  });

test('someone who turns to another page can look around, and listen from there', async ({ page }) => {
  await open(page, 'alice/101');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await onPage(page, 2);
  await page.waitForTimeout(700);
  await onPage(page, 2);
  await page.keyboard.press('l');
  await expect(button(page, say.listen)).toBeVisible();
  await page.keyboard.press('l');
  await expect(saying(page)).toBeInViewport();
  await onPage(page, 2);
});

test('a tap on a word stops the voice, and it can read on from there', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  const there = page.locator('[data-b="2"] [data-s="0"]');
  await there.tap({ position: { x: 60, y: 8 } });
  await expect(button(page, say.listen)).toBeVisible();
  await button(page, say.fromHere).click();
  await expect(page.locator('.b-card-word')).toBeHidden();
  await expect(saying(page)).toHaveCount(1);
  const [word, sentence] = await Promise.all([saying(page).boundingBox(), there.boundingBox()]);
  expect(word?.y).toBeGreaterThan((sentence?.y ?? 0) - 4);
});

test('it reads on from the word itself, not from where its sentence begins', async ({ page }) => {
  await open(page, 'alice/101');
  const box = await page.locator('[data-b="0"] [data-s="0"]').first().boundingBox();
  if (!box) throw new Error('No sentence');
  // In the third line of the first sentence.
  const at = { x: box.x + 60, y: box.y + box.height * 0.6 };
  await page.touchscreen.tap(at.x, at.y);
  const first = page.evaluate(
    () =>
      new Promise<DOMRect>((done) => {
        const layer = document.querySelector('.b-book > .b-leaves > .b-spoken');
        if (!layer) return;
        new MutationObserver((_, all) => {
          const word = layer.querySelector('[data-colour="saying"]');
          if (!word) return;
          all.disconnect();
          done(word.getBoundingClientRect().toJSON());
        }).observe(layer, { childList: true });
      }),
  );
  await button(page, say.fromHere).click();
  const { left, right, top, bottom } = await first;
  expect(left).toBeLessThanOrEqual(at.x);
  expect(right).toBeGreaterThanOrEqual(at.x);
  expect(top).toBeLessThanOrEqual(at.y);
  expect(bottom).toBeGreaterThanOrEqual(at.y);
});

test('stopped while the phone was locked, it shows the word where it stopped', async ({ page }) => {
  await page.addInitScript(() => {
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      addEventListener('call', () => this.pause(), { once: true });
      return play.call(this);
    };
  });
  await open(page, 'alice/101');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  const place = () => saying(page).getAttribute('style');
  await page.evaluate(() => {
    // Nothing is drawn while the phone is locked, and the sound goes on.
    window.requestAnimationFrame = () => 0;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  await page.waitForTimeout(300);
  const before = await place();
  await page.waitForTimeout(1200);
  await page.evaluate(() => dispatchEvent(new Event('call')));
  expect(await place()).toBe(before);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(button(page, say.listen)).toBeVisible();
  expect(await place()).not.toBe(before);
});

test('a page in another language has a voice too, and another one when the language changes', async ({
  page,
}) => {
  await open(page, 'alice/101');
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  await page.locator('.b-reader-bar').getByRole('button', { name: say.translate }).click();
  const asked = page.waitForRequest('**/sections/101/aloud');
  await button(page, 'தமிழ்').click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'ta');
  await expect(saying(page)).toHaveCount(0);
  await button(page, say.listen).click();
  await expect(saying(page)).toHaveCount(1);
  expect((await asked).postDataJSON()).toMatchObject({ lang: 'ta' });
});

test('it says why it cannot read, and tries again', async ({ page }) => {
  await open(page, 'alice/101');
  await page.route('**/sections/*/aloud', (route) =>
    route.fulfill({ status: 502, json: { error: 'failed' } }),
  );
  await button(page, say.listen).click();
  await expect(page.locator('.b-foot')).toContainText(trouble.failed[0]);
  await page.unroute('**/sections/*/aloud');
  await button(page, trouble.again).click();
  await expect(saying(page)).toHaveCount(1);
});

test('their own book is read aloud only after they have said yes', async ({ page }) => {
  await open(page, 'alice/101');
  await page.goto('/books');
  const rain = '<p>It rained for a week. Nobody went out.</p>'.repeat(20);
  await page
    .getByLabel(words.en.shelf.bring)
    .setInputFiles(makeEpub({ 'one.xhtml': `<h2>Rain</h2>${rain}` }));
  await expect(page).toHaveURL(/\/read\/u_/);
  await button(page, say.listen).click();
  await button(page, say.send.yes).click();
  await expect(saying(page)).toHaveCount(1);
});

import { words } from '../../web/words.ts';
import { middleOf, turnTo } from './hands.ts';
import { devices, expect, type Page, test } from './test.ts';

/** An open book with a mouse and room for two pages. */

const { read: say } = words.en;
const { viewport, userAgent } = devices['Desktop Chrome'];
test.use({ viewport, userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const card = (page: Page) => page.locator('.b-card-word');
const colour = (page: Page, name: string) => page.getByRole('button', { name: `${say.highlight}: ${name}` });
const pages = (page: Page) => page.locator('.b-foot .page');
const bands = (page: Page, colour: string) =>
  page.locator(`.b-book > .b-leaves > .b-behind [data-colour="${colour}"]`);

async function open(page: Page, path: string, hint = 'seen') {
  await page.addInitScript((hint) => {
    localStorage.setItem('bolbo-lang', 'en');
    if (hint && !localStorage.getItem('bolbo-hint')) localStorage.setItem('bolbo-hint', hint);
  }, hint);
  await page.goto(`/read/${path}`);
  await expect(page.getByRole('heading').first()).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
}

const isStill = (page: Page) => expect(page.locator('.b-flip')).toHaveCount(0);

test('two pages lie open, and a leaf turns between them', async ({ page }) => {
  await open(page, 'alice/101');
  await expect(pages(page)).toHaveText(/^1–2 /);
  await page.getByRole('button', { name: say.on }).click();
  await expect(page.locator('.b-flip')).toHaveCount(1);
  await expect(pages(page)).toHaveText(/^3–4 /);
  await isStill(page);
  await page.keyboard.press('Shift+Space');
  await expect(pages(page)).toHaveText(/^1–2 /);
  await isStill(page);
  await page.mouse.move(640, 400);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 30);
  await expect(pages(page)).toHaveText(/^3–4 /);
  await isStill(page);
  await expect(pages(page)).toHaveText(/^3–4 /);
});

test('the end of a section is always the right page', async ({ page }) => {
  await open(page, 'alice/101');
  const tellIt = page.getByRole('button', { name: say.tellIt }).first();
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    await isStill(page);
    await expect(tellIt).toBeInViewport({ ratio: 1, timeout: 200 });
  }).toPass();
  expect((await tellIt.boundingBox())?.x).toBeGreaterThan(640);
  await page.getByRole('button', { name: say.goOn }).first().click();
  await expect(pages(page)).toHaveText(/^1/);
});

test('the kite on a blank page stays on that page', async ({ page }) => {
  // At this height the first part ends on a right page, so the next left one is blank.
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'bade-bhai-sahab/1');
  await turnTo(page, page.getByRole('button', { name: say.tellIt }));
  // The turning leaf carries a second kite.
  await isStill(page);
  const parts = page.locator('.b-blank path');
  await expect(parts.first()).toBeInViewport();
  for (const part of await parts.all()) {
    const box = await part.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThan(640);
  }
  // Its sticks are lines, not a patch.
  await expect(parts.last()).toHaveCSS('fill', 'none');
});

test('a click on a word says what it means, and so does a double click', async ({ page }) => {
  await open(page, 'alice/101');
  const word = await middleOf(page.getByText('Alice was beginning to get very tired'), 'sister');
  await page.mouse.dblclick(...word);
  await expect(card(page).getByRole('strong')).toHaveText('sister');
  await expect(card(page).locator('.meaning p:not(.waits)')).toHaveText(/^[a-z ]+$/i);
  await expect(card(page)).toBeInViewport({ ratio: 1 });
  await expect(pages(page)).toHaveText(/^1–2 /);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.mouse.click(...word, { button: 'right' });
  await expect(card(page).getByRole('strong')).toHaveText('sister');
});

test('the mouse is dragged over words to highlight them', async ({ page }) => {
  await open(page, 'alice/101');
  const sentence = page.getByText('So she was considering in her own mind');
  const [from, to] = [await middleOf(sentence, 'considering'), await middleOf(sentence, 'stupid')];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
  await expect(card(page)).toBeHidden();
  await page.mouse.up();
  await expect(card(page).getByRole('strong')).toBeHidden();
  await colour(page, say.colours.parrot).click();
  await expect(bands(page, 'parrot')).toHaveCount(3);

  // From the highlight to the whole sentence, in another colour.
  await page.mouse.click(...from);
  await page.getByRole('button', { name: say.whole }).click();
  await colour(page, say.colours.monsoon).click();
  await expect(bands(page, 'parrot')).toHaveCount(0);
  expect(await bands(page, 'monsoon').count()).toBeGreaterThan(3);
});

test('everything can be done with keys', async ({ page }) => {
  await open(page, 'alice/101');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await colour(page, say.colours.haldi).press('Enter');
  await expect(bands(page, 'haldi').first()).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.locator('.b-ribbon')).toBeVisible();
  await page.keyboard.press('t');
  await page.getByRole('button', { name: 'हिन्दी' }).press('Enter');
  await expect(page.locator('.b-book > .b-leaves > .b-words')).toHaveAttribute('lang', 'hi');
});

test('the first book says how a mouse works on it', async ({ page }) => {
  await open(page, 'alice/101', '');
  await expect(page.getByRole('complementary', { name: say.hint.title })).toContainText('Click a word');
  await page.getByRole('button', { name: say.hint.ok }).click();
  await expect(page.getByRole('complementary')).toBeHidden();
});

test('the last leaf of a chapter turns into the next one', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1');
  await page.waitForTimeout(1500); // the next one is fetched while they read
  const goOn = page.getByRole('button', { name: say.goOn });
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    await isStill(page);
    await expect(goOn).toBeInViewport({ timeout: 200 });
  }).toPass();
  // Not only for a moment: a chapter that is laid out again would wipe the leaf away.
  await page.evaluate(() => {
    let frames = 0;
    const count = () => {
      if (document.querySelector('.b-flip')) document.body.dataset.frames = String(++frames);
      requestAnimationFrame(count);
    };
    count();
  });
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL('/read/bade-bhai-sahab/2');
  await isStill(page);
  expect(await page.evaluate(() => Number(document.body.dataset.frames))).toBeGreaterThan(5);
});

test('with less movement, pages change without a leaf', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'alice/101');
  await page.keyboard.press('ArrowRight');
  await expect(pages(page)).toHaveText(/^3–4 /);
  await expect(page.locator('.b-flip')).toHaveCount(0);
});

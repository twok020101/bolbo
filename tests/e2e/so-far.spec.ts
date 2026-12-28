import alice from '../../stories/alice/cue-101.json' with { type: 'json' };
import pool from '../../stories/alice/cue-202.json' with { type: 'json' };
import brothers from '../../stories/bade-bhai-sahab/part-2.json' with { type: 'json' };
import { words } from '../../web/words.ts';
import { expect, type Page, test } from './test.ts';

/** Someone comes back to a book on another day, and hears where they were. */

test.use({ locale: 'en-IN' });

const { read } = words.en;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The text itself has a button of the same name wherever a section ends. */
const inSlip = (page: Page, name: string) =>
  page.getByRole('complementary').getByRole('button', { name, exact: true });
/** What we wrote about the section that they finished. */
const TOLD = alice.soFar.en;

/** They read in Alice, so many days ago. */
async function hasRead(page: Page, { days = 2, n = 102, block = 10 } = {}) {
  await page.addInitScript(
    ({ days, n, block }) => {
      if (localStorage.getItem('bolbo-lang')) return;
      localStorage.setItem('bolbo-lang', 'en');
      localStorage.setItem('bolbo-hint', 'seen');
      localStorage.setItem('bolbo-talk-consent', '1');
      const now = new Date();
      const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000) - days;
      localStorage.setItem(
        'bolbo-book-alice',
        JSON.stringify({ marks: [], folds: [], n, at: [block, 0], day }),
      );
    },
    { days, n, block },
  );
}

test('who comes back on another day can hear the story so far, once', async ({ page }) => {
  await hasRead(page);
  await page.goto('/read/alice/102');
  await expect(page.getByText(read.welcomeBack)).toBeVisible();
  await inSlip(page, read.soFar).click();
  await expect(page.getByText(TOLD)).toBeVisible();
  await inSlip(page, read.goOn).click();
  await expect(page.getByText(TOLD)).toHaveCount(0);
  await page.reload();
  await expect(button(page, read.contents)).toBeVisible();
  await expect(page.locator('.b-foot')).toContainText('Your turn');
  await expect(page.getByText(read.welcomeBack)).toHaveCount(0);
});

test('nobody is asked who was here today, and Contents still has it', async ({ page }) => {
  await hasRead(page, { days: 0 });
  await page.goto('/read/alice/102');
  await expect(page.locator('.b-foot')).toContainText('Your turn');
  await expect(page.getByText(read.welcomeBack)).toHaveCount(0);
  await button(page, read.contents).click();
  await inSlip(page, read.soFar).click();
  await expect(page.getByText(TOLD)).toBeVisible();
});

test('while the page is still being translated, it is told in the language they chose', async ({ page }) => {
  await hasRead(page, { days: 0 });
  await page.route('**/api/books/alice/sections/*/hi', () => {}); // never answers
  await page.goto('/read/alice/102');
  await button(page, read.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(page.locator('.b-foot')).toContainText(read.translating);
  await button(page, read.contents).click();
  await inSlip(page, read.soFar).click();
  await expect(page.getByText(alice.soFar.hi)).toBeVisible();
});

test('the page after a part has that part as well', async ({ page }) => {
  await hasRead(page);
  await page.goto('/read/bade-bhai-sahab/2');
  await expect(page.locator('.b-foot')).toContainText('Your turn');
  const end = page.locator('.b-end:visible').last();
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    await expect(end).toBeInViewport({ timeout: 700 });
  }).toPass();
  await button(page, read.contents).click();
  await inSlip(page, read.soFar).click();
  await expect(page.getByText(brothers.soFar.en)).toBeVisible();
});

test('there is nothing to tell on the first page', async ({ page }) => {
  await hasRead(page, { n: 101, block: 0 });
  await page.goto('/read/alice/101');
  await expect(page.locator('.b-foot')).toContainText('Your turn');
  await expect(page.getByText(read.welcomeBack)).toHaveCount(0);
  await button(page, read.contents).click();
  await expect(page.getByText('Chapters')).toBeVisible();
  await expect(inSlip(page, read.soFar)).toHaveCount(0);
});

for (const size of [
  { width: 197, height: 330 }, // a phone at 200%, between the bars of the browser
  { width: 390, height: 844 },
  { width: 1280, height: 760 },
]) {
  test(`everything can be reached at ${size.width}x${size.height}`, async ({ page }) => {
    const reached = async (name: string) => {
      await inSlip(page, name).scrollIntoViewIfNeeded();
      await expect(inSlip(page, name)).toBeInViewport({ ratio: 0.99 });
    };
    await page.setViewportSize(size);
    await hasRead(page);
    await page.goto('/read/alice/102');
    for (const name of [read.goOn, read.soFar]) await reached(name);
    await page.screenshot({ path: `test-results/back-${size.width}.png` });
    await inSlip(page, read.soFar).click();
    await expect(page.getByText(TOLD)).toBeVisible();
    await reached(read.goOn);
    await page.screenshot({ path: `test-results/so-far-${size.width}.png` });
  });
}

for (const size of [
  { width: 375, height: 553 },
  { width: 390, height: 664 },
]) {
  test(`three sections leave the way back in sight at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await hasRead(page, { n: 301, block: 2 });
    await page.goto('/read/alice/301');
    await inSlip(page, read.soFar).click();
    await expect(page.getByText(pool.soFar.en)).toBeVisible();
    await expect(inSlip(page, read.goOn)).toBeInViewport({ ratio: 0.99 });
  });
}

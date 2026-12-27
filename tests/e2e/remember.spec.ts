import { expect, type Page, test } from '@playwright/test';
import { words } from '../../web/words.ts';
import { turnTo } from './hands.ts';
import { speaking } from './made-up-voice.ts';

/** What was read comes back: someone from the book asks about it, and a word stands in its sentence again. */

test.use({ launchOptions: { args: speaking({ talk: 3, pause: 1 }) }, locale: 'en-IN' });

const { remember, meet, tell, read } = words.en;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const says = (page: Page) => page.locator('.says');

/** Someone who has read a section of Alice and looked up a word there. */
async function hasRead(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('bolbo-lang')) return;
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
    localStorage.setItem('bolbo-talk-consent', '1');
    const again = { times: 0, day: 0 };
    const sentence = 'There was nothing so very remarkable in that.';
    const learnt = [{ word: 'remarkable', sentence, lang: 'en', meaning: 'not usual', again }];
    const kept = { marks: [], folds: [], n: 101, at: [0, 0], learnt, ends: { 101: again } };
    localStorage.setItem('bolbo-book-alice', JSON.stringify(kept));
    localStorage.setItem('bolbo-reading', 'alice');
  });
}

test('the end of a section and a word whose meaning was read come back', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
  });
  await page.goto('/books');
  await expect(page.locator('.b-books')).toBeVisible();
  await expect(button(page, remember.enter)).toHaveCount(0);
  await page.goto('/read/alice/101');
  await turnTo(page, button(page, meet.one('Alice')).first());
  await page.goto('/books');
  await button(page, remember.enter).click();
  await expect(says(page)).toHaveText('What was in the jar?');
});

test('a reader answers Alice, looks at a word, and reads on', async ({ page }) => {
  await hasRead(page);
  await page.goto('/books');
  await button(page, remember.enter).click();
  await expect(says(page)).toHaveText('What was in the jar?');
  await button(page, meet.type).click();
  await page.getByRole('textbox').fill('It was empty.');
  await page.getByRole('textbox').press('Enter');
  await expect(says(page)).toHaveText('It was empty, sadly.');
  await expect(page.getByText(/^Alice was beginning to get very tired/)).toBeVisible();
  await expect(page.getByText(remember.again(1), { exact: true })).toBeVisible();

  await button(page, remember.next).click();
  await expect(page.locator('mark')).toHaveText('remarkable');
  await expect(page.getByText('not usual')).toHaveCount(0);
  await button(page, remember.show).click();
  await expect(page.getByText('not usual')).toBeVisible();
  await button(page, remember.knew).click();

  await expect(page.getByText(remember.over)).toBeVisible();
  await button(page, read.goOn).click();
  await expect(page).toHaveURL(/\/read\/alice\/101/);
  await page.goto('/books');
  await expect(page.locator('.b-books')).toBeVisible();
  await expect(button(page, remember.enter)).toHaveCount(0);
});

test('an answer can be said aloud', async ({ page }) => {
  await hasRead(page);
  await page.goto('/remember');
  await button(page, tell.talk).click();
  await expect(button(page, tell.done)).toBeVisible();
  await page.waitForTimeout(2500);
  await button(page, tell.done).click();
  await expect(says(page)).toHaveText('It was empty, sadly.');
});

test('nobody has to answer', async ({ page }) => {
  await hasRead(page);
  await page.goto('/remember');
  await button(page, remember.tell).click();
  await expect(says(page)).toHaveText('It was empty, sadly.');
  await expect(page.getByText(remember.again(1), { exact: true })).toBeVisible();
});

test('someone in danger gets the numbers of people who listen', async ({ page }) => {
  await hasRead(page);
  await page.goto('/remember');
  await button(page, meet.type).click();
  await page.getByRole('textbox').fill('I want to die.');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('link', { name: meet.call('14416') })).toHaveAttribute('href', 'tel:14416');
});

for (const size of [
  { width: 197, height: 330 }, // a phone at 200%, between the bars of the browser
  { width: 320, height: 568 },
  { width: 1280, height: 760 },
]) {
  test(`everything can be reached at ${size.width}x${size.height}`, async ({ page }) => {
    const reached = async (name: string) => {
      await button(page, name).scrollIntoViewIfNeeded();
      await expect(button(page, name)).toBeInViewport({ ratio: 0.99 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide).toBeLessThanOrEqual(size.width);
    };
    await page.setViewportSize(size);
    await hasRead(page);
    await page.goto('/remember');
    await expect(says(page)).toHaveText('What was in the jar?');
    for (const name of [tell.talk, meet.type, remember.tell]) await reached(name);
    await button(page, remember.tell).click();
    await reached(remember.next);
    await button(page, remember.next).click();
    await reached(remember.show);
    await button(page, remember.show).click();
    for (const name of [remember.knew, remember.notYet]) await reached(name);
  });
}

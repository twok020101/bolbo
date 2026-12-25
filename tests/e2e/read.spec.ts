import { expect, type Page, test } from '@playwright/test';
import type { TellingView } from '../../shared/api.ts';
import sample from '../../shared/sample-telling.json' with { type: 'json' };

const title = (page: Page, name: string) => page.getByRole('heading', { name });
const choose = (page: Page, lang: 'हिन्दी' | 'English') => page.getByRole('button', { name: lang }).click();

/** Opens part 1 as on a first visit. */
async function begin(page: Page, lang: 'हिन्दी' | 'English') {
  await page.goto('/');
  await choose(page, lang);
  await expect(title(page, lang === 'हिन्दी' ? 'बड़े भाई साहब' : 'Bade Bhai Sahab')).toBeFocused();
}

/** Scrolls until this text is at the top of the page. */
const scrollTo = (page: Page, text: string) =>
  page.getByText(text).evaluate((paragraph) => paragraph.scrollIntoView());

/** This text is at the top of the page. A line is over 30 pixels high, so a few more or less are the same place. */
async function expectAtTop(page: Page, text: string) {
  await expect
    .poll(async () => {
      const box = await page.getByText(text).boundingBox();
      const bar = await page.locator('.b-bar').boundingBox();
      return box && bar && Math.abs(box.y - bar.y - bar.height);
    })
    .toBeLessThan(4);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('a first visit: choose Hindi, read, open and close a meaning', async ({ page }) => {
      await begin(page, 'हिन्दी');
      await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

      const word = page.getByRole('button', { name: 'हाशियों' });
      const meaning = page.getByText('पन्ने के किनारे');
      await word.click();
      await expect(meaning).toBeInViewport({ ratio: 1 });
      await word.click();
      await expect(meaning).toBeHidden();
      await word.press('Enter');
      await expect(meaning).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(meaning).toBeHidden();
      await word.click();
      await page.getByText('“कहाँ थे?”').click();
      await expect(meaning).toBeHidden();

      const fold = page.getByRole('button', { name: 'अब आप सुनाइए' });
      await fold.scrollIntoViewIfNeeded();
      await fold.click();
      await expect(page).toHaveURL('/tell/bade-bhai-sahab/1');
      await page.goBack();
      await expect(title(page, 'बड़े भाई साहब')).toBeInViewport();
    });

    test('the other language keeps the place in the text', async ({ page }) => {
      await begin(page, 'हिन्दी');
      await scrollTo(page, 'मैं रोता हूँ।');
      await choose(page, 'English');
      await expectAtTop(page, 'I cry.');
      await choose(page, 'हिन्दी');
      await expectAtTop(page, 'मैं रोता हूँ।');
    });

    test('the next part, and back to the same place on the next visit', async ({ page }) => {
      await begin(page, 'English');
      await page.getByRole('button', { name: 'Read Kabuliwala' }).click();
      await expect(title(page, 'Kabuliwala')).toBeFocused();
      await page.getByRole('button', { name: 'Read Part 2' }).click();
      await expect(page).toHaveURL('/read/kabuliwala/2');
      await expect(title(page, 'Kabuliwala, Rabindranath Tagore')).toBeInViewport();

      const paragraph = await page.locator('.b-page p').nth(4).innerText();
      await scrollTo(page, paragraph);
      await page.getByRole('button', { name: 'Watch' }).click();
      await expect(page).toHaveURL('/watch');
      await page.goBack();
      await expectAtTop(page, paragraph);
      await page.reload();
      await expectAtTop(page, paragraph);
      await page.goto('/');
      await expect(page).toHaveURL('/read/kabuliwala/2');
      await expectAtTop(page, paragraph);
    });

    test('nothing sticks out sideways, even with large text', async ({ page }) => {
      const tooWide = (box: string) =>
        page.locator(box).evaluate((element) => element.scrollWidth - element.clientWidth);
      // Twice the zoom is half the width.
      await page.setViewportSize({ width: viewport.width / 2, height: viewport.height / 2 });
      await page.goto('/');
      await expect(page.getByRole('heading')).toBeVisible();
      expect(await tooWide('.b-open')).toBe(0);
      await choose(page, 'हिन्दी');
      for (const part of ['bade-bhai-sahab/1', 'bade-bhai-sahab/2', 'bade-bhai-sahab/3', 'kabuliwala/1']) {
        await page.goto(`/read/${part}`);
        await expect(page.getByRole('heading')).toBeVisible();
        expect(await tooWide('.b-scroll')).toBe(0);
      }
    });
  });
}

test('whoever brought them here can be heard telling this part', async ({ page }) => {
  const view: TellingView = {
    telling: { ...sample, v: 1, story: 'bade-bhai-sahab', part: 1 } as TellingView['telling'],
    teller: { id: 'p1', name: 'Asha' },
    mine: false,
    followed: false,
    hearted: false,
    asked: false,
    next: 't2',
    audience: 'everyone',
    review: 'passed',
  };
  await page.route('/api/tellings/t1', (route) => route.fulfill({ json: view }));
  await begin(page, 'English');
  await page.goto('/read/bade-bhai-sahab/2?from=t1');
  await page.getByRole('button', { name: 'Hear Asha tell Part 2' }).click();
  await expect(page).toHaveURL('/t/t2');

  // Their Part 2 is not offered under another part.
  await page.goto('/read/bade-bhai-sahab/3?from=t1');
  await expect(page.getByRole('link', { name: 'The whole story' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hear/ })).toBeHidden();
});

test('a page that is not there leads back into the story', async ({ page }) => {
  await begin(page, 'English');
  await page.goto('/read/bade-bhai-sahab/9');
  await expect(page.getByRole('alert')).toContainText('There is no such page.');
  await page.getByRole('button', { name: 'Read Part 1' }).click();
  await expect(title(page, 'Bade Bhai Sahab')).toBeVisible();
});

test('closing the telling leads to its page, and so does a part that can’t be told yet', async ({ page }) => {
  await begin(page, 'English');
  await page.goto('/tell/bade-bhai-sahab/2');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL('/read/bade-bhai-sahab/2');
  await page.goto('/tell/kabuliwala/1');
  await expect(page).toHaveURL('/read/kabuliwala/1');
});

test('without a connection, the page says so and waits', async ({ page, context }) => {
  await begin(page, 'English');
  await page.route(/part-2/, (route) => route.abort());
  await page.goto('/read/bade-bhai-sahab/2');
  await expect(page.getByRole('alert')).toContainText('You’re offline.');
  await context.unrouteAll();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(title(page, 'Bade Bhai Sahab, Munshi Premchand')).toBeVisible();
});

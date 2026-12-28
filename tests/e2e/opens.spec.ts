import { expect, test } from './test.ts';

test('the app opens with a choice of language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
  // The name from index.html has made way for the one of this screen.
  await expect(page.getByRole('img', { name: 'Bolbo' })).toBeVisible();
});

for (const { name, button, address } of [
  { name: 'to the books', button: 'Read a book', address: '/books' },
  { name: 'to the videos', button: 'Watch', address: '/watch' },
]) {
  test(`then ${name}, and it doesn’t ask again`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Read a story, or watch one?' })).toBeFocused();
    await page.getByRole('button', { name: button }).click();
    await expect(page).toHaveURL(address);
    await page.goto('/');
    await expect(page).toHaveURL('/books');
    await expect(page.getByRole('heading', { name: 'Books', exact: true })).toBeFocused();
  });
}

test('in large text and with less movement both ways in can still be reached', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 }); // a phone at 200%
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('button', { name: 'किताब पढ़िए' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'वीडियो देखिए' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'वीडियो देखिए' }).click();
  await expect(page).toHaveURL('/watch');
});

test('the sky and the name are there before any file is', async ({ page }) => {
  await page.route(/\.(css|tsx?|js)\b/, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Bolbo' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(205, 231, 248)');
});

test('the strip behind the clock follows the screen', async ({ page }) => {
  const strip = page.locator('meta[name="theme-color"]');
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-letters', JSON.stringify({ size: 1, night: true }));
  });
  await page.goto('/books');
  await expect(strip).toHaveAttribute('content', 'rgb(205, 231, 248)');
  await page.goto('/watch');
  await expect(strip).toHaveAttribute('content', 'rgb(26, 31, 92)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(26, 31, 92)');
  await page.goto('/read/bade-bhai-sahab/1');
  await expect(strip).toHaveAttribute('content', 'rgb(17, 20, 61)');
});

test('the tab is called after the screen, also after a link that had a name of its own', async ({ page }) => {
  await page.goto('/read/alice/101');
  await expect(page).toHaveTitle('Alice’s Adventures in Wonderland, Down the Rabbit-Hole, Part 1 · Bolbo');
  await page.getByRole('button', { name: 'Books', exact: true }).click();
  await expect(page).toHaveTitle('Books · Bolbo');
  await page.goBack();
  await expect(page).toHaveTitle(/^Alice/);
});

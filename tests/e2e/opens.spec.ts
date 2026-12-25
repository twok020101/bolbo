import { expect, test } from '@playwright/test';

test('the app opens with a choice of language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
  // The name from index.html has made way for the one of this screen.
  await expect(page.getByRole('img', { name: 'Bolbo' })).toBeVisible();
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

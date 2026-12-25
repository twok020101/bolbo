import { expect, test } from '@playwright/test';

test('the app opens with a choice of language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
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

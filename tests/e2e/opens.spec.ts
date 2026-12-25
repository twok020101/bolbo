import { expect, test } from '@playwright/test';

test('the app opens with a choice of language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Bolbo' })).toBeVisible();
});

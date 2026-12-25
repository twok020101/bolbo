import { expect, type Page, test } from '@playwright/test';
import { speaking } from './made-up-voice.ts';

test.use({ launchOptions: { args: speaking({ pause: 1, talk: 2 }, { pause: 3, talk: 2 }, { pause: 1 }) } });

async function tell(page: Page, secs: number) {
  await page.getByRole('button', { name: /^(Talk|Tell it again)$/ }).click();
  await expect(page.getByText(`In all: ${secs}.`)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Tell it again' })).toBeEnabled({ timeout: 20_000 });
}

test('records, cleans and plays back, twice in one visit, and sends nothing', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()));
  await page.goto('/lab/sound');
  const result = page.locator('pre');

  await tell(page, 9);
  await expect(result).toContainText('Started playing by itself: yes');
  await expect(result).toContainText('Noise removal: removed');
  await expect(result).not.toContainText(/Error|LOST/);
  const [, cleaned] = /Cleaned: ([\d.]+) s/.exec(await result.innerText()) ?? [];
  // 4 s of talking and a pause of 0.4 s are left of the 9 s.
  expect(Number(cleaned)).toBeGreaterThan(4.2);
  expect(Number(cleaned)).toBeLessThan(5.2);

  await page.getByRole('button', { name: 'Music: off' }).click();
  await page.getByRole('button', { name: 'Play before' }).click();
  await expect
    .poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(0.3);

  await tell(page, 3);
  await expect(result).toContainText('Telling 2');
  await expect(result).not.toContainText('Error');
  expect(sent).toEqual([]);
});

test('keeps what was said when the phone locks in the middle', async ({ page }) => {
  await page.goto('/lab/sound');
  await page.getByRole('button', { name: 'Talk' }).click();
  await expect(page.getByText('In all: 3.')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('status')).toContainText('Tap Done to use what you said');
  await page.waitForTimeout(1000); // it must not go on recording
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('pre')).toContainText(/Length: 3\.\d s by the clock, 3\.\d s decoded/);
  await expect(page.locator('pre')).not.toContainText('Error');
});

test('says so when the microphone is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('', 'NotAllowedError');
    };
  });
  await page.goto('/lab/sound');
  await page.getByRole('button', { name: 'Talk' }).click();
  await expect(page.getByRole('status')).toContainText('The microphone did not open');
  await expect(page.locator('pre')).toContainText('blocked');
  await expect(page.getByRole('button', { name: 'Talk' })).toBeEnabled();
});

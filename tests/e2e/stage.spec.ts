import { expect, type Page, test } from '@playwright/test';

/** Opens the stage's test page. A film is 'sample', 'family', or a scene such as '2/kites'. */
async function open(page: Page, film: string) {
  await page.goto(`/lab/stage?film=${film}`);
  await expect(page.locator('.video[data-ready]')).toBeVisible();
}

const stage = (page: Page) => page.getByRole('button', { name: /^(sample|family|\d\/\w+)$/ });
const state = (page: Page) => page.locator('output');
const seek = (page: Page, seconds: number) => page.getByLabel('Seek').fill(String(seconds));
const picture = (page: Page, name: string) => page.locator(`.b-actor:visible img[src*="/${name}"]`);

test('a film follows the voice to its end', async ({ page }) => {
  await open(page, 'sample');
  await stage(page).click();
  await expect(state(page)).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('.b-cap')).toContainText('तो दो भाई थे');
  await seek(page, 55);
  await expect(state(page)).toHaveAttribute('data-state', 'ended', { timeout: 10_000 });
  await expect(state(page)).toContainText('59.2 s');
});

test('a jump shows that moment, forwards and backwards', async ({ page }) => {
  await open(page, 'sample');
  await seek(page, 15.4);
  await expect(picture(page, 'football.webp')).toBeVisible();
  await expect(page.locator('.b-cap b.now')).toHaveText('football');
  await seek(page, 2);
  await expect(picture(page, 'football.webp')).toHaveCount(0);
  await expect(picture(page, 'brother-study.webp')).toBeVisible();
});

test('a tap stops the video and shows the play sign, another goes on', async ({ page }) => {
  await open(page, '1/field');
  const sign = page.locator('.b-play');
  await stage(page).click();
  await expect(state(page)).toHaveAttribute('data-state', 'playing');
  await stage(page).click();
  await expect(sign).toBeVisible();
  await stage(page).click();
  await expect(sign).toBeHidden();
  await expect(state(page)).toHaveAttribute('data-state', 'playing');
});

test('a drawing that comes after the voice has ended still turns the card', async ({ page }) => {
  await open(page, 'sample');
  await seek(page, 58);
  await expect(page.locator('.b-said')).toHaveText('comics');
  await stage(page).click();
  await expect(state(page)).toHaveAttribute('data-state', 'ended');
  await expect(page.locator('.b-drawn')).toBeHidden();
  await page.getByRole('button', { name: 'Drawing arrives' }).click();
  await expect(page.locator('.b-drawn canvas.drawing')).toBeVisible();
});

test('a family video plays every answer, with or without a voice', async ({ page }) => {
  await open(page, 'family');
  await seek(page, 58.8);
  await stage(page).click();
  const cards = page.locator('.b-peg:visible');
  await expect(cards).toHaveText([/आशा/, /पापा/], { timeout: 10_000 });
  await seek(page, 76.5);
  await expect(cards).toHaveCount(4);
  await expect(state(page)).toHaveAttribute('data-state', 'ended', { timeout: 10_000 });
});

test('when the phone refuses the sound, the play sign waits', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('No tap', 'NotAllowedError'));
  });
  await open(page, 'sample');
  await stage(page).click();
  await expect(page.locator('.b-play')).toBeVisible();
  await expect(state(page)).toHaveAttribute('data-state', 'paused');
});

test('when something else stops the voice, the play sign waits', async ({ page }) => {
  await page.addInitScript(() => {
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      Object.assign(window, { stopVoice: () => this.pause() });
      return play.call(this);
    };
  });
  await open(page, 'sample');
  await stage(page).click();
  await expect(page.locator('.b-cap')).toContainText('तो दो भाई थे');
  await page.evaluate('stopVoice()');
  await expect(page.locator('.b-play')).toBeVisible();
  await expect(state(page)).toHaveAttribute('data-state', 'paused');
  await stage(page).click();
  await expect(state(page)).toHaveAttribute('data-state', 'playing');
});

test('with less movement everything is still told', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'sample');
  await seek(page, 15);
  await stage(page).click();
  await expect(picture(page, 'football.webp')).toBeVisible();
  const running = 'document.querySelector(".b-stage").getAnimations({ subtree: true })';
  const longest = await page.evaluate<number>(
    `Math.max(...${running}.map((a) => Number(a.effect.getTiming().duration)))`,
  );
  expect(longest).toBe(150);
});

test('a whole book shows its things, each with its shadow', async ({ page }) => {
  await page.goto('/lab/stage?story=alice&film=101/rabbit');
  await expect(page.locator('.video[data-ready]')).toBeVisible();
  await seek(page, 6);
  await expect(picture(page, 'thing-watch.svg')).toBeVisible();
  await expect(picture(page, 'thing-watch.shadow.webp')).toBeVisible();
});

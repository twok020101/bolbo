import { expect, type Page, test } from '@playwright/test';
import { speaking } from './made-up-voice.ts';

test.use({ launchOptions: { args: speaking({ talk: 5, pause: 5 }, { talk: 5 }) }, locale: 'en-IN' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const question = (page: Page) => page.getByRole('heading', { name: /What did you do when/ });

/** Opens the screen as someone who has agreed before, unless `asked` is true. */
async function open(page: Page, { asked = false } = {}) {
  // Without the fold a test starts two seconds sooner.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (!asked) await page.addInitScript(() => localStorage.setItem('bolbo-consent', '1'));
  // Keeps what the microphone gives and what has played, to see that all of it ends.
  await page.addInitScript(() => {
    const { mediaDevices } = navigator;
    const real = mediaDevices.getUserMedia.bind(mediaDevices);
    const tracks: MediaStreamTrack[] = [];
    mediaDevices.getUserMedia = async (wanted) => {
      const stream = await real(wanted);
      tracks.push(...stream.getTracks());
      return stream;
    };
    const players = new Set<HTMLMediaElement>();
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      players.add(this);
      return play.call(this);
    };
    Object.assign(window, {
      micState: () => tracks.map(({ readyState }) => readyState),
      isPlaying: () => [...players].some(({ paused }) => !paused),
    });
  });
  await page.goto('/tell/bade-bhai-sahab/1');
}
const micState = (page: Page) => page.evaluate<string[]>('micState()');
const isPlaying = (page: Page) => page.evaluate<boolean>('isPlaying()');
const micIsClosed = (page: Page) => expect.poll(() => micState(page)).not.toContain('live');

const warnsBeforeClosing = (page: Page) =>
  page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));

async function tell(page: Page, secs = 5) {
  await button(page, 'Talk').click();
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible();
  await page.waitForTimeout(secs * 1000);
  await button(page, 'Done').click();
}

test('from the first word to a video that everyone can see', async ({ page }) => {
  await open(page, { asked: true });
  await button(page, 'Talk').click();
  await button(page, 'Not now').click();
  expect(await micState(page)).toEqual([]);

  await button(page, 'Talk').click();
  await button(page, 'I agree').click();
  await expect(page.locator('.b-hint')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.b-hint[data-gone="true"]')).toHaveCount(1);
  await button(page, 'Done').click();

  await expect(question(page)).toBeFocused();
  await button(page, 'Talk').click();
  await page.waitForTimeout(1500);
  await button(page, 'Done').click();
  await expect(page.locator('.b-answer .b-said')).toHaveText('cricket');

  await expect(page.locator('.b-cap b.now')).toBeVisible();
  await button(page, 'Everyone').click();
  await page.getByLabel('Post as').fill('आशा');
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/me');
  const me = await (await page.request.get('/api/me')).json();
  expect(me).toMatchObject({ name: 'आशा', tellings: [{ audience: 'everyone', review: 'passed' }] });
  expect(await micState(page)).toEqual(['ended', 'ended']);
});

test('without a microphone they type, and Bolbo reads it', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('', 'NotAllowedError');
    };
  });
  await button(page, 'Talk').click();
  await expect(page.getByText('The microphone is off.')).toBeVisible();
  await expect(page.getByText('Bolbo’s voice will read it.')).toBeVisible();
  await page.getByLabel('Type it instead').fill('Do bhai the. Chhota hamesha football khelta tha.');
  await button(page, 'Done').click();

  await button(page, 'Type it').click();
  await page.getByLabel(/What did you do when/).fill('kite');
  await button(page, 'OK').click();
  await expect(page.locator('.b-answer .b-said')).toHaveText('kite');
  await expect(button(page, 'Only family')).toBeEnabled({ timeout: 15_000 });
  await button(page, 'Only family').click();
  await page.getByLabel('Post as').fill('Asha');
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/family');
});

test('a lost connection is waited out, and nothing has to be told again', async ({ page, context }) => {
  await open(page);
  await button(page, 'Talk').click();
  await page.waitForTimeout(4600);
  await context.setOffline(true);
  await button(page, 'Done').click();
  await button(page, 'Skip').click();
  await expect(page.getByText('You’re offline.')).toBeVisible();
  await context.setOffline(false);
  await expect(button(page, 'Everyone')).toBeEnabled({ timeout: 15_000 });
});

test('when the video can’t be made, another try uses the same recording and answer', async ({ page }) => {
  await open(page);
  let refused = 0;
  await page.route('**/make', (route) =>
    ++refused > 2 ? route.continue() : route.fulfill({ status: 502, json: { error: 'failed' } }),
  );
  await tell(page);
  await button(page, 'Skip').click();
  await expect(page.getByText('What you said is still here.')).toBeVisible({ timeout: 15_000 });
  expect(await warnsBeforeClosing(page)).toBe(true);
  await button(page, 'Try again').click();
  await expect(page.locator('.b-cap b.now')).toBeVisible({ timeout: 15_000 });
  expect(refused).toBe(3);
  await expect(button(page, 'Everyone')).toBeEnabled();
  expect(await warnsBeforeClosing(page)).toBe(false);
  expect(await micState(page)).toEqual(['ended']);
});

test('a locked phone keeps what was said, and leaving stops the microphone and the sound', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Talk').click();
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { value: false });
  });
  await expect(page.getByText('We still have what you said.')).toBeVisible();
  await micIsClosed(page);
  await button(page, 'Make it from this').click();
  await button(page, 'Skip').click();
  await expect(page.locator('.b-cap b.now')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => isPlaying(page)).toBe(true);
  await button(page, 'Record it again').click();
  await expect.poll(() => isPlaying(page)).toBe(false);

  await button(page, 'Talk').click();
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible();
  await button(page, 'Close').click();
  await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
  await micIsClosed(page);
});

test('after five tellings they hear it before they start', async ({ page }) => {
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { left: 0, tellings: [], id: '', name: '' } }),
  );
  await open(page);
  await expect(page.getByRole('alert')).toContainText('You’ve told five today.');
  await button(page, 'Watch').click();
  await expect(page).toHaveURL('/watch');
});

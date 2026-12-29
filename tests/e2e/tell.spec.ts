import { CONSENT } from '../../shared/consent.ts';
import { TYPED_LETTERS } from '../../shared/limits.ts';
import { words } from '../../web/words.ts';
import { speaking } from './made-up-voice.ts';
import { expect, type Page, type Route, test } from './test.ts';

test.use({ launchOptions: { args: speaking({ talk: 5, pause: 5 }, { talk: 5 }) }, locale: 'en-IN' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const question = (page: Page) => page.getByRole('heading', { name: /What did you do when/ });

/** Opens the screen as someone who has agreed before, unless `asked` is true. */
async function open(page: Page, { asked = false, section = 'bade-bhai-sahab/1' } = {}) {
  // Without the fold a test starts two seconds sooner.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const consent = String(CONSENT);
  if (!asked) await page.addInitScript((agreed) => localStorage.setItem('bolbo-consent', agreed), consent);
  // Keeps everything that uses the phone, to see that all of it ends.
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
    const contexts: AudioContext[] = [];
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        contexts.push(this);
      }
    };
    const cleaners = new Set<Worker>();
    window.Worker = class extends Worker {
      constructor(url: URL | string, options?: WorkerOptions) {
        super(url, options);
        cleaners.add(this);
      }
      override terminate() {
        super.terminate();
        cleaners.delete(this);
      }
    };
    const micState = () => tracks.map(({ readyState }) => readyState);
    const isPlaying = () => [...players].some(({ paused }) => !paused);
    const inUse = {
      microphone: () => micState().includes('live'),
      sound: () => contexts.some(({ state }) => state === 'running'),
      cleaner: () => cleaners.size > 0,
      player: isPlaying,
    };
    Object.assign(window, {
      micState,
      isPlaying,
      playedTo: () => Math.max(...[...players].map(({ currentTime }) => currentTime)),
      inUse: () => Object.entries(inUse).flatMap(([name, isOn]) => (isOn() ? name : [])),
    });
  });
  await page.goto(`/tell/${section}`);
}

/**
 * What had the focus while the last tap was still being handled. An iPhone brings its keyboard only for that, and not
 * for a box that takes the focus a moment later.
 */
async function seeTaps(page: Page) {
  await page.evaluate(() => {
    // After the app's own listeners, and after what they changed is on the page.
    addEventListener('click', () => {
      document.body.dataset.focused = document.activeElement?.localName;
    });
  });
  return (box: string) => expect(page.locator('body')).toHaveAttribute('data-focused', box);
}

const micState = (page: Page) => page.evaluate<string[]>('micState()');
const isPlaying = (page: Page) => page.evaluate<boolean>('isPlaying()');
/** What is on now: 'microphone', 'sound', 'cleaner' and 'player'. */
const inUse = (page: Page) => expect.poll(() => page.evaluate<string[]>('inUse()'));
const micIsClosed = (page: Page) => expect.poll(() => micState(page)).not.toContain('live');

const warnsBeforeClosing = (page: Page) =>
  page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));

/** As when the phone is locked, or the app is left for another one. */
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

async function tell(page: Page, secs = 5) {
  await button(page, 'Talk').click();
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible();
  await page.waitForTimeout(secs * 1000);
  await button(page, 'Done').click();
}

test('with large text, what they agree to starts at its beginning', async ({ page }) => {
  await page.setViewportSize({ width: 197, height: 330 }); // a phone at 200%, between the bars of the browser
  await open(page, { asked: true });
  await button(page, words.en.tell.talk).click();
  const title = page.getByRole('heading', { name: words.en.tell.agree.first });
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport({ ratio: 1 });
  await button(page, words.en.tell.agree.yes).scrollIntoViewIfNeeded();
  await button(page, words.en.tell.agree.yes).click();
  await expect(page.getByRole('heading', { name: words.en.tell.listening })).toBeVisible();
});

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
  // Cut out here from the characters that were drawn for this telling.
  await expect(page.locator('.b-actor img[src^="blob:"]').first()).toBeAttached();
  const focusedInTap = await seeTaps(page);
  await button(page, 'Everyone').click();
  await focusedInTap('input');
  await page.getByLabel('Post as').fill('आशा');
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/me');
  const me = await (await page.request.get('/api/me')).json();
  expect(me).toMatchObject({ name: 'आशा', tellings: [{ audience: 'everyone', review: 'passed' }] });
  expect(await micState(page)).toEqual(['ended', 'ended']);

  // Watch opens with what they have just told, however many others there are.
  const mine = page.locator('.b-reel').first().getByText(words.en.me.you, { exact: true });
  await button(page, 'Watch').click();
  await expect(mine).toBeVisible();
});

test('a section of a whole book becomes a video too', async ({ page }) => {
  await open(page, { section: 'alice/101' });
  await expect(page.getByText('There was a girl called Alice')).toBeVisible();
  await tell(page);
  await button(page, 'Skip').click();
  await expect(page.locator('.b-cap b.now')).toBeVisible();
  await button(page, 'Everyone').click();
  await page.getByLabel('Post as').fill('Asha');
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/me');
  await expect(page.getByText('Alice in Wonderland')).toBeVisible();
});

test('OK works at once, also when a slow connection answers late', async ({ page }) => {
  await open(page, { section: 'alice/101' });
  await tell(page);
  // What the video asks first, whether they have a name, comes back only when they are typing it.
  const isTyping = Promise.withResolvers<void>();
  let asked = 0;
  await page.route('/api/me', async (route) => {
    if (route.request().method() === 'GET') asked++;
    if (asked === 1) await isTyping.promise;
    await route.continue();
  });
  await button(page, 'Skip').click();
  await button(page, 'Everyone').click();
  await page.getByLabel('Post as').fill('Asha');
  const late = page.waitForResponse('/api/me');
  isTyping.resolve();
  await (await late).finished();
  await page.evaluate(() => new Promise(requestAnimationFrame)); // the page has read it
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/me');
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
  // No tap led here, so no keyboard comes and the box doesn't pretend that it will.
  await expect(page.getByPlaceholder('Tap here to type')).not.toBeFocused();
  await page.getByLabel('Type it instead').fill('Do bhai the. Chhota hamesha football khelta tha.');
  await button(page, 'Done').click();

  const focusedInTap = await seeTaps(page);
  await button(page, 'Type it').click();
  await focusedInTap('input');
  await page.getByLabel(/What did you do when/).fill('kite');
  await button(page, 'OK').click();
  await expect(page.locator('.b-answer .b-said')).toHaveText('kite');
  await expect(button(page, 'Only family')).toBeEnabled({ timeout: 15_000 });
  await button(page, 'Only family').click();
  await page.getByLabel('Post as').fill('Asha');
  await button(page, 'OK').click();
  await expect(page).toHaveURL('/family');
});

test('someone who can’t talk aloud now types from the start, after the same question', async ({ page }) => {
  await open(page, { asked: true });
  const small = page.getByText('Nobody hears this until you post it.');
  await expect(small).toBeInViewport();
  await button(page, 'Type it instead').click();
  await expect(page.getByRole('heading', { name: words.en.tell.agree.first })).toBeVisible();
  const focusedInTap = await seeTaps(page);
  await button(page, words.en.tell.agree.yes).click();
  await focusedInTap('textarea');
  expect(await micState(page)).toEqual([]);
  // The way back to the voice, where the small print can't be reached while they talk.
  await button(page, 'Say it aloud').click();
  const place = await button(page, 'Talk').boundingBox();
  await button(page, 'Talk').click();
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible();
  await expect(small).toBeHidden();
  await expect(button(page, 'Type it instead')).toBeHidden();
  expect(await button(page, 'Done').boundingBox()).toEqual(place);
});

test('whoever says no to the microphone is asked again, and can type meanwhile', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('', 'NotAllowedError');
    };
    // As in Safari, where a no counts only once.
    navigator.permissions.query = async () => ({ state: 'prompt' }) as PermissionStatus;
  });
  await button(page, 'Talk').click();
  await expect(page.getByText('The microphone is off for now.')).toBeVisible();
  await button(page, 'Say it aloud').click();
  await expect(button(page, 'Talk')).toBeVisible();
});

test('a typed story that is too long is not cut off in secret', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('', 'NotAllowedError');
    };
  });
  await button(page, 'Talk').click();
  const box = page.getByLabel(words.en.tell.write);
  const says = page.getByRole('status');
  await box.fill('a'.repeat(TYPED_LETTERS - 61));
  await expect(says).toHaveText(words.en.tell.readByUs);
  await box.fill('a'.repeat(TYPED_LETTERS + 24));
  await expect(says).toHaveText(words.en.room(-24));
  await expect(box).toHaveValue('a'.repeat(TYPED_LETTERS + 24));
  await expect(button(page, 'Done')).toBeDisabled();
  await box.fill(`${'a'.repeat(TYPED_LETTERS)} `);
  await expect(says).toHaveText(words.en.room(0));
  await button(page, 'Done').click();
  await expect(question(page)).toBeVisible();
});

test('nobody is heard, and a tap on “Type it instead” brings the keyboard', async ({ page }) => {
  await open(page);
  await button(page, 'Talk').click();
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible();
  await page.evaluate(() => {
    // Nothing that was said counts.
    Object.defineProperty(AnalyserNode.prototype, 'getFloatTimeDomainData', { value() {} });
  });
  await page.waitForTimeout(1500);
  await button(page, 'Done').click();
  const focusedInTap = await seeTaps(page);
  await button(page, 'Type it instead').click();
  await focusedInTap('textarea');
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

test('while the credits are used up, what they said still becomes a video in their voice', async ({
  page,
}) => {
  await open(page);
  const rests = (route: Route) => route.fulfill({ status: 503, json: { error: 'resting' } });
  await page.route('**/pieces/**', rests);
  await page.route('**/scenes', rests);
  await tell(page);
  await button(page, 'Skip').click();
  await expect(page.getByText(words.en.video.noWords)).toBeVisible({ timeout: 15_000 });
  await expect(button(page, 'Everyone')).toBeEnabled();
});

test('a locked phone keeps what was said, and leaving stops the microphone and the sound', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Talk').click();
  await page.waitForTimeout(2000);
  await hide(page, true);
  await hide(page, false);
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

test('after the fifth telling they hear it before they start another', async ({ page }) => {
  let left = 1;
  await page.route('**/api/me', (route) =>
    left ? route.continue() : route.fulfill({ json: { left, tellings: [], id: '', name: '' } }),
  );
  await open(page);
  await tell(page);
  await button(page, 'Skip').click();
  await expect(page.locator('.b-cap b.now')).toBeVisible({ timeout: 15_000 });
  left = 0;
  await button(page, 'Record it again').click();
  await expect(page.getByRole('alert')).toContainText('You’ve told five today.');
});

test('leaving at any step lets go of everything', async ({ page }) => {
  const again = () => button(page, 'Now you tell it').click();
  await open(page);
  await inUse(page).toEqual(['cleaner']);
  await button(page, 'Close').click();
  await inUse(page).toEqual([]);

  await again();
  await button(page, 'Talk').click();
  await inUse(page).toEqual(['microphone', 'sound', 'cleaner']);
  await button(page, 'Close').click();
  await inUse(page).toEqual([]);

  await again();
  await tell(page);
  await expect(question(page)).toBeVisible();
  // The tap on Done woke the music. It must not play into the answer.
  await inUse(page).toEqual(['cleaner']);
  await button(page, 'Talk').click();
  await inUse(page).toEqual(['microphone', 'sound', 'cleaner']);
  await button(page, 'Close').click();
  await inUse(page).toEqual([]);

  await again();
  await tell(page);
  await button(page, 'Skip').click();
  await inUse(page).toContain('player');
  await page.goBack();
  await inUse(page).toEqual([]);
});

test('a video that is ready while the phone is locked waits for a tap', async ({ page }) => {
  await open(page);
  let locked = () => {};
  const isLocked = new Promise<void>((resolve) => {
    locked = resolve;
  });
  await page.route('**/make', async (route) => {
    await isLocked;
    await route.continue();
  });
  await tell(page);
  await button(page, 'Skip').click();
  await hide(page, true);
  locked();
  const sign = page.locator('.b-play');
  await expect(sign).toBeVisible({ timeout: 15_000 });
  // The sign is also there after the end, so look at how far it came.
  expect(await page.evaluate<number>('playedTo()')).toBeLessThan(1);
  await hide(page, false);
  expect(await isPlaying(page)).toBe(false);
  await page.locator('.b-stage').click();
  await expect(sign).toBeHidden();
  await expect.poll(() => isPlaying(page)).toBe(true);
});

test('a microphone that can’t be recorded is closed, and they type', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    MediaRecorder.prototype.start = () => {
      throw new DOMException('No encoder', 'NotSupportedError');
    };
  });
  await button(page, 'Talk').click();
  await expect(page.getByRole('textbox')).toBeVisible();
  await inUse(page).toEqual(['cleaner']);
});

test('a clean-up that could not load is loaded when it is needed', async ({ page }) => {
  let lost = 0;
  await page.route(/\.wasm$/, (route) => {
    lost++;
    return route.abort();
  });
  await open(page);
  await expect.poll(() => lost).toBeGreaterThan(1);
  await page.unroute(/\.wasm$/);
  await tell(page);
  await button(page, 'Skip').click();
  await expect(page.locator('.b-cap b.now')).toBeVisible({ timeout: 15_000 });
});

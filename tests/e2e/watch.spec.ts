import type { Feed } from '../../shared/api.ts';
import { likenessWords } from '../../shared/consent.ts';
import { LANGUAGES } from '../../shared/languages.ts';
import { words } from '../../web/words.ts';
import { Person } from './person.ts';
import { type APIRequestContext, expect, type Locator, type Page, request, test } from './test.ts';

declare global {
  interface Window {
    /** Every <audio> that was ever told to play. */
    sounds: Set<HTMLMediaElement>;
  }
}

const { watch: say, trouble, part, readIt } = words.en;

let meera: Person;
let rohan: Person;
let zoya: Person;
/** Their Part 1. */
let order: string[] = [];
let meeraNext = '';

/** Someone new with this name. `page.request` makes it the person at that page. */
const teller = async (name: string, home = '', browser?: APIRequestContext) =>
  new Person(browser ?? (await request.newContext()), home).join(name);

test.beforeAll(async ({ baseURL }) => {
  [meera, rohan, zoya] = await Promise.all([
    teller('Meera', baseURL),
    teller('Rohan', baseURL),
    teller('Zoya', baseURL),
  ]);
  const last = await zoya.tell({ voice: 'bolbo', audience: 'everyone' });
  const second = await rohan.tell({ voice: 'own', audience: 'everyone' });
  const first = await meera.tell({ secs: 4, audience: 'everyone' });
  meeraNext = await meera.tell({ part: 2, audience: 'everyone' });
  order = [first, second, last];
  await Promise.all([rohan.tap('heart', first), zoya.tap('heart', first, second)]);
});

/**
 * Everyone's tests share one database, so the feed is cut down to what this file told, in this order. How the server
 * orders it is tested in tests/worker/feed.test.ts.
 */
async function open(page: Page, path = '/watch', ids = order) {
  await page.route('**/api/feed', async (route) => {
    const feed: Feed = await (await route.fetch()).json();
    const ours = (id: string) => ids.includes(id);
    await route.fulfill({
      json: {
        ids: ids.filter((id) => feed.ids.includes(id)),
        first: feed.first.filter(({ telling }) => ours(telling.id)),
      },
    });
  });
  await page.goto(path);
}

const reel = (page: Page) => page.locator('.b-reel:not([inert])');
const fold = (page: Page) => reel(page).locator('.b-flap');
const link = (page: Page, name: string) => reel(page).getByRole('button', { name, exact: true });
/** The scrolling has stopped, so exactly one reel can be used. */
const lands = (page: Page, name: string) =>
  expect(reel(page).locator('.b-byline b')).toHaveText([name], { timeout: 10_000 });

/**
 * Something on the page under the video, once that page has stopped moving. Playwright tries to scroll to a button that
 * moves, and here that would bring the next reel.
 */
async function choose(page: Page, choice: string | Locator) {
  const button = typeof choice === 'string' ? link(page, choice) : choice;
  await expect(button).toBeVisible();
  await reel(page)
    .locator('.floorpage')
    .evaluate((sheet) =>
      Promise.allSettled(sheet.getAnimations({ subtree: true }).map(({ finished }) => finished)),
    );
  await button.click();
}

async function swipe(page: Page, reels: 1 | -1 = 1) {
  const phone = await page.context().newCDPSession(page);
  const gesture = {
    x: 200,
    y: 400,
    yDistance: -300 * reels,
    speed: 2000,
    gestureSourceType: 'touch' as const,
  };
  await phone.send('Input.synthesizeScrollGesture', gesture);
}

test('a swipe brings the next one, and only the reel on screen plays', async ({ page }) => {
  await page.addInitScript(() => {
    window.sounds = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.sounds.add(this);
      return play.call(this);
    };
  });
  /** How many <audio> were ever used, and what is playing now. */
  const sound = () =>
    page.evaluate(() => [
      window.sounds.size,
      ...[...window.sounds].filter((audio) => !audio.paused).map((audio) => audio.src),
    ]);

  await open(page);
  await lands(page, 'Meera');
  await reel(page).locator('.b-stage').click(); // in case this browser wants a tap before it plays sound
  await expect(page).toHaveURL(`/t/${order[0]}`);

  await swipe(page);
  await lands(page, 'Rohan');
  await expect(page).toHaveURL(`/t/${order[1]}`);
  // Its voice was fetched while the first one played.
  await expect.poll(sound).toEqual([1, expect.stringMatching(/^blob:/)]);
  await expect(page.locator('.b-watch')).toHaveCount(3);
  await expect(page.locator('.b-reel[inert] .b-play:visible')).toHaveCount(0);

  await swipe(page);
  await lands(page, 'Zoya');
  await expect(reel(page).locator('.b-byline')).toContainText(say.typed);
  await swipe(page, -1);
  await lands(page, 'Rohan');
});

test('the count shows only after a tap on the heart, and stays after swiping back', async ({ page }) => {
  await open(page);
  await lands(page, 'Meera');
  const heart = reel(page).locator('.b-heart');
  await expect(heart).toHaveText('');
  await heart.click();
  await expect(heart).toHaveText(say.liked(2));
  await expect
    .poll(async () => (await meera.me()).tellings.find(({ id }) => id === order[0])?.hearts)
    .toBe(3);

  await page.keyboard.press('ArrowDown');
  await lands(page, 'Rohan');
  await page.keyboard.press('ArrowDown');
  await lands(page, 'Zoya');
  await page.keyboard.press('ArrowUp');
  await lands(page, 'Rohan');
  await page.keyboard.press('ArrowUp');
  await lands(page, 'Meera');
  await expect(heart).toHaveText(say.liked(2));
  await heart.click();
  await expect(heart).toHaveText('');
});

test('a heart that did not arrive is taken back, and the page says why', async ({ page }) => {
  await open(page);
  await lands(page, 'Meera');
  await page.route('**/heart', (route) => route.abort());
  await reel(page).locator('.b-heart').click();
  await expect(reel(page).getByRole('alert')).toContainText(trouble.offline[0]);
  await expect(reel(page).locator('.b-heart')).toHaveAttribute('aria-pressed', 'false');
});

test('after Follow, their next part is the first reel', async ({ page }) => {
  await open(page);
  await lands(page, 'Meera');
  // The button turns at once, but leaving before the server has answered would cancel the request.
  const saved = page.waitForResponse('**/follow');
  await reel(page).getByRole('button', { name: say.follow }).click();
  await expect(reel(page).getByRole('button', { name: say.following })).toBeVisible();
  await saved;
  await page.goto('/watch');
  await expect(page).toHaveURL(`/t/${meeraNext}`);
  await lands(page, 'Meera');
  await expect(reel(page).locator('.b-byline')).toContainText(part(2));
});

test('what they watched comes last the next time, and at its end they read who is next', async ({ page }) => {
  await open(page);
  await lands(page, 'Meera');
  // The page under the reel is there from the start. Only at the end does it come up.
  const next = link(page, say.nextIs('Rohan', 'Bade Bhai Sahab'));
  await expect(next).toBeInViewport({ ratio: 1, timeout: 10_000 });
  await page.keyboard.press('ArrowDown');
  await lands(page, 'Rohan');
  const placeOf = async (id = '') =>
    ((await (await page.request.get('/api/feed')).json()) as Feed).ids.indexOf(id);
  await expect.poll(async () => (await placeOf(order[0])) > (await placeOf(order[2]))).toBe(true);
});

test('someone who reads the book is told when a video goes past their page', async ({ page }) => {
  await page.goto('/read/bade-bhai-sahab/1');
  await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
  await expect(page.locator('.b-foot')).toBeVisible();
  await open(page, `/t/${meeraNext}`);
  await lands(page, 'Meera');
  await expect(reel(page).locator('.b-byline')).toContainText(say.past);
  await page.keyboard.press('ArrowDown');
  await expect(page).toHaveURL(`/t/${order[0]}`);
  await expect(reel(page).locator('.b-byline')).not.toContainText(say.past);
});

test('the fold comes up at the end, opens the next page, and back returns to the same reel', async ({
  page,
}) => {
  await open(page, `/t/${order[1]}`);
  await lands(page, 'Rohan');
  await expect(reel(page).locator('.b-watch[data-page=up]')).toBeVisible({ timeout: 10_000 });
  await expect(fold(page)).toHaveText(say.next);
  await fold(page).click();
  await expect(page).toHaveURL(/\/read\/bade-bhai-sahab\/2/);
  await expect.poll(async () => (await rohan.me()).tellings[0]?.asks).toBe(1);
  await page.goBack();
  await lands(page, 'Rohan');
});

test('a shared link opens that telling, with the feed below it', async ({ page }) => {
  await open(page, `/t/${order[2]}`);
  await lands(page, 'Zoya');
  await page.keyboard.press('ArrowDown');
  await lands(page, 'Meera');
});

test('when the phone wants a tap before it plays sound, a puppet is already there', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await open(page, `/t/${order[2]}`);
  await expect(reel(page).locator('.b-play')).toBeVisible();
  await expect(reel(page).locator('.b-stage .b-actor').first()).toBeInViewport();
});

test('a shared telling that is gone says so, and the feed is below it', async ({ page }) => {
  await open(page, `/t/${crypto.randomUUID()}`);
  await expect(reel(page).getByRole('alert')).toContainText(trouble.gone[0]);
  await link(page, say.nextVideo).click();
  await lands(page, 'Meera');
});

test('the feed ends with the story, not with another video', async ({ page }) => {
  await open(page, '/watch', order.slice(0, 1));
  await lands(page, 'Meera');
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 300);
  await expect(reel(page).getByRole('heading', { name: say.yourTurn })).toBeVisible();
  await expect(reel(page).locator('.b-asker .b-actor')).toBeVisible();
  await expect(page.locator('.b-reel')).toHaveCount(2);
  await reel(page)
    .getByRole('button', { name: readIt(part(1)) })
    .click();
  await expect(page).toHaveURL(/\/read\/bade-bhai-sahab\/1/);
});

test('an empty feed invites the first voice', async ({ page }) => {
  await open(page, '/watch', []);
  await expect(page.getByRole('heading', { name: say.yourTurn })).toBeVisible();
  await expect(page.getByText(say.first)).toBeVisible();
  // His rod ends behind the fold that he stands on.
  const bottomOf = (part: string) =>
    page.locator(part).evaluate((element) => element.getBoundingClientRect().bottom);
  await expect(page.locator('.b-turn .b-actor')).toBeVisible();
  expect(await bottomOf('.b-turn .rod')).toBeLessThan(await bottomOf('.b-turn .b-flap'));
});

test('without a connection it says so, and tries again', async ({ page }) => {
  await open(page, '/watch', order);
  await lands(page, 'Meera'); // or its own question would be the one that is lost
  await page.route('**/api/feed', (route) => route.abort(), { times: 1 });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText(trouble.offline[0]);
  await page.getByRole('button', { name: trouble.again }).click();
  await lands(page, 'Meera');
});

test('your own telling has no heart, and Delete asks once', async ({ page, baseURL }) => {
  const me = await teller('Kabir', baseURL, page.request);
  const mine = await me.tell({ audience: 'everyone' });
  await open(page, `/t/${mine}`);
  await lands(page, words.en.me.you);
  await expect(reel(page).locator('.b-heart, .b-follow')).toHaveCount(0);
  await link(page, say.more).click();
  await choose(page, say.remove);
  await expect(reel(page).getByRole('alert')).toContainText(say.sure.remove);
  await choose(page, say.yes.remove);
  await expect(reel(page).getByRole('alert')).toContainText(trouble.gone[0]);
  expect((await me.me()).tellings).toEqual([]);
});

test('a tap on More before the first reel has landed is not undone', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, watching) => {
      if (!document.querySelector('.b-watch .b-play')) return; // the stage isn't built yet
      watching.disconnect();
      document.querySelector<HTMLElement>('.b-watch .tools button')?.click();
    }).observe(document, { childList: true, subtree: true });
  });
  await open(page);
  await expect(page.locator('.b-watch')).toHaveCount(2); // so it has landed
  await page.waitForTimeout(300);
  // Looks only once, because the page also comes up when the video ends.
  expect(await reel(page).locator('.b-watch').getAttribute('data-page')).toBe('up');
});

test.describe('the words on a reel', () => {
  const plate = (page: Page) => reel(page).locator('.b-cap');
  const choice = (page: Page, name: string) => reel(page).getByRole('button', { name, exact: true });
  const LATIN = /^[a-z\s,.।]+$/;

  test('are in the language of the app, and say who translated them', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    await expect(plate(page)).toHaveText(LATIN);
    await expect(plate(page)).toHaveAttribute('lang', 'en');
    await expect(reel(page).locator('.b-byline')).toContainText(say.translated);
  });

  test('can be the teller’s own, on this reel and every one after it', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    await link(page, say.language).click();
    await expect(choice(page, 'English')).toHaveAttribute('aria-pressed', 'true');
    await expect(choice(page, 'हिन्दी')).toHaveCount(0); // it was told in Hindi
    await choose(page, say.asTold);
    await expect(page.locator('.b-reel:not([inert]) .b-watch')).toHaveAttribute('data-page', 'edge');
    await expect(plate(page)).toContainText(/[क-ह]/);
    await expect(reel(page).locator('.b-byline')).not.toContainText(say.translated);
    await swipe(page);
    await lands(page, 'Rohan');
    await expect(plate(page)).toHaveAttribute('lang', 'hi-IN');
    await page.reload();
    await lands(page, 'Rohan');
    await expect(plate(page)).toHaveAttribute('lang', 'hi-IN');
  });

  test('are made for the first person who wants that language', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    await link(page, say.language).click();
    const made = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/ta'),
    );
    await choose(page, 'தமிழ்');
    await made;
    await expect(plate(page)).toHaveAttribute('lang', 'ta');
    await expect(plate(page)).toContainText(/[அ-ஹ]/);
  });

  test.describe('where there is little room', () => {
    /** Nothing that lies on the video covers its words, or a button. */
    const covered = (page: Page) =>
      reel(page)
        .locator('.vid')
        .evaluate((video) => {
          const plates = [...video.querySelectorAll('.b-cap, .who, .b-follow, .tools button')]
            .map((plate) => plate.getBoundingClientRect())
            .filter(({ width }) => width > 0);
          return plates.filter((a, i) =>
            plates.some(
              (b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
            ),
          ).length;
        });

    /** Only on this screen: other tests count the hearts. */
    const like = async (page: Page) => {
      await page.route('**/heart', (route) => route.fulfill({ json: { hearts: 3 } }));
      await reel(page).locator('.b-heart').click();
      await expect(reel(page).locator('.b-heart span')).toHaveText(say.liked(2));
    };

    for (const [how, width, height] of [
      ['upright', 390, 664],
      ['at 115%', 341, 580],
      ['at 150%, between the bars of the browser', 262, 440],
      ['on its side', 734, 330],
      ['on its side, when it is a large one', 932, 350],
    ] as const)
      test(`they are clear of the buttons on a phone ${how}, and of who liked it`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await lands(page, 'Meera');
        await expect(plate(page)).toHaveText(LATIN);
        expect(await covered(page)).toBe(0);
        await like(page);
        expect(await covered(page)).toBe(0);
        // And there is still someone to see.
        const heights = await reel(page)
          .locator('.b-actor .body')
          .evaluateAll((puppets) => puppets.map((puppet) => puppet.getBoundingClientRect().height));
        expect(Math.max(...heights)).toBeGreaterThan(80);
      });

    test('at 200%, between the bars of the browser, following is on the page as well', async ({ page }) => {
      await page.setViewportSize({ width: 197, height: 330 });
      await open(page);
      await lands(page, 'Meera');
      await expect(plate(page)).toHaveText(LATIN);
      expect(await covered(page)).toBe(0);
      await like(page);
      expect(await covered(page)).toBe(0);
      await link(page, say.more).click();
      await choose(page, say.follow);
      await expect(link(page, say.following)).toBeVisible();
    });

    test('at 200% they are too, and their language is on the page', async ({ page }) => {
      await page.setViewportSize({ width: 195, height: 420 });
      await open(page);
      await lands(page, 'Meera');
      await expect(plate(page)).toHaveText(LATIN);
      expect(await covered(page)).toBe(0);
      await link(page, say.more).click();
      await choose(page, say.language);
      await choose(page, say.asTold);
      await expect(plate(page)).toHaveAttribute('lang', 'hi-IN');
    });
  });

  test('are not offered in another language when their teller was never told of it', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => request.url().includes('/subtitles/') && asked.push(request.url()));
    await page.route('**/api/tellings/*', async (route) => {
      const view = await (await route.fetch()).json();
      await route.fulfill({ json: { ...view, readable: false } });
    });
    await open(page, `/t/${order[0]}`, []);
    await lands(page, 'Meera');
    await expect(plate(page)).toHaveAttribute('lang', 'hi-IN');
    await expect(link(page, say.more)).toBeVisible();
    await expect(link(page, say.language)).toHaveCount(0);
    expect(asked).toEqual([]);
  });

  test('stay the teller’s own when there is no translation', async ({ page }) => {
    await page.route('**/subtitles/**', (route) => route.fulfill({ status: 502, json: { error: 'failed' } }));
    await open(page);
    await lands(page, 'Meera');
    await expect(reel(page).locator('.b-byline')).toContainText(say.missing);
    await expect(plate(page)).toHaveAttribute('lang', 'hi-IN');
  });
});

test.describe('a voice like the teller’s', () => {
  const byline = (page: Page) => reel(page).locator('.b-byline');
  const voices = (page: Page) => reel(page).getByRole('group', { name: say.hearIn });
  /** By someone else than the three above, whose places in the feed are counted on. */
  const allowed = async () => {
    const asha = await teller('Asha', test.info().project.use.baseURL);
    const id = await asha.tell({ secs: 8, voice: 'own', audience: 'everyone' });
    await asha.allowVoice(id);
    return id;
  };
  const hear = (page: Page, name: string) => voices(page).getByRole('button', { name, exact: true });

  test('is heard only by who asks for it, always with a label, and the real one is back after a swipe', async ({
    page,
  }) => {
    const id = await allowed();
    const asked: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (/^\/api\/.*\/voices?\b/.test(pathname)) asked.push(pathname);
    });
    await open(page, `/t/${id}`, order.slice(1, 2));
    await lands(page, 'Asha');
    await link(page, say.language).click();
    await expect(hear(page, say.realVoice)).toHaveAttribute('aria-pressed', 'true');
    await expect(voices(page)).not.toContainText('हिन्दी'); // it was told in Hindi
    await expect(reel(page).getByRole('status')).toHaveText(say.byAI('Asha', false));
    expect(asked.filter((path) => !path.endsWith('/voice'))).toEqual([]);

    await choose(page, hear(page, 'English'));
    await expect(byline(page)).toContainText(say.likeness('Asha', false));
    await expect(page.locator('.b-reel:not([inert]) .b-watch')).toHaveAttribute('data-page', 'edge');
    await expect.poll(() => asked).toContain(`/api/media/${id}/voice-en`);
    await expect(reel(page).locator('.b-cap b.now')).toBeVisible();

    await swipe(page);
    await lands(page, 'Rohan');
    await link(page, say.language).click();
    await expect(voices(page)).toHaveCount(0); // Rohan was never asked, or said no
    await page.keyboard.press('ArrowUp');
    await lands(page, 'Asha');
    await expect(byline(page)).not.toContainText(say.likeness('Asha', false));
  });

  test('says so when it could not be made, and the real one stays', async ({ page }) => {
    const id = await allowed();
    await page.route('**/voices/**', (route) => route.fulfill({ status: 502, json: { error: 'failed' } }));
    await open(page, `/t/${id}`, []);
    await lands(page, 'Asha');
    await link(page, say.language).click();
    await choose(page, hear(page, 'English'));
    await expect(reel(page).getByRole('status')).toHaveText(say.noVoice);
    await expect(hear(page, say.realVoice)).toHaveAttribute('aria-pressed', 'true');
    await choose(page, hear(page, say.realVoice));
    await expect(page.locator('.b-reel:not([inert]) .b-watch')).toHaveAttribute('data-page', 'edge');
    await expect(byline(page)).not.toContainText(say.likeness('Asha', false));
  });

  test('does not break in on someone who went on to something else', async ({ page }) => {
    const id = await allowed();
    let arrive = () => {};
    const waiting = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    await page.route('**/voices/**', async (route) => {
      await waiting;
      await route.fulfill({ status: 204 });
    });
    await open(page, `/t/${id}`, []);
    await lands(page, 'Asha');
    await link(page, say.language).click();
    await choose(page, hear(page, 'English'));
    await expect(reel(page).getByRole('status')).toHaveText(say.speaking);
    await link(page, say.more).click();
    await choose(page, say.report);
    const arrived = page.waitForResponse('**/voices/**');
    arrive();
    await arrived;
    await page.waitForTimeout(500);
    await expect(reel(page).getByRole('alert')).toContainText(say.sure.report);
    await expect(byline(page)).not.toContainText(say.likeness('Asha', false));
  });

  test('is the teller’s to allow and to take back', async ({ page, baseURL }) => {
    const me = await teller('Kabir', baseURL, page.request);
    const mine = await me.tell({ secs: 8, voice: 'own', audience: 'everyone' });
    await open(page, `/t/${mine}`, order.slice(1, 2));
    await lands(page, words.en.me.you);
    await link(page, say.language).click();
    await expect(reel(page)).toContainText(likenessWords.en);
    await expect(voices(page)).toHaveCount(0);
    await choose(page, say.allow);
    await choose(page, hear(page, 'English'));
    await expect(byline(page)).toContainText(say.likeness('', true));
    const voice = `/api/media/${mine}/voice-en`;
    expect((await page.request.get(voice)).status()).toBe(200);

    await link(page, say.language).click();
    await choose(page, say.forbid);
    await expect(voices(page)).toHaveCount(0);
    await expect(byline(page)).not.toContainText(say.likeness('', true));
    expect((await page.request.get(voice)).status()).toBe(404);

    // Allowed again, it still begins with the real one.
    await link(page, say.language).click();
    await choose(page, say.allow);
    await expect(hear(page, say.realVoice)).toHaveAttribute('aria-pressed', 'true');
    await expect(byline(page)).not.toContainText(say.likeness('', true));

    // Nobody can allow it for someone else.
    await swipe(page);
    await lands(page, 'Rohan');
    await link(page, say.language).click();
    await expect(link(page, say.asTold)).toBeVisible();
    await expect(link(page, say.allow)).toHaveCount(0);
  });
});

test.describe('an AI storyteller', () => {
  let ids: string[] = [];
  test.beforeAll(async ({ baseURL }, { project }) => {
    const browser = await request.newContext();
    const kabir = await new Person(browser, baseURL ?? '').joinAsAi(`e-two-e-${project.name}`, 'Kabir AI');
    const told = { secs: 8, voice: 'own', audience: 'everyone' } as const;
    ids = [await kabir.tell(told), await kabir.tell({ ...told, part: 2 })];
    await kabir.allowVoice(...ids);
  });

  test('speaks every language, and goes on in the one that was chosen', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (sent) => asked.push(`${sent.method()} ${new URL(sent.url()).pathname}`));
    await open(page, `/t/${ids[0]}`, ids.slice(1));
    await lands(page, 'Kabir AI');
    await link(page, say.language).click();
    const languages = reel(page).getByRole('group', { name: say.watchIn }).getByRole('button');
    // It was told in Hindi, so that is the first one. It speaks the language of the app from the start.
    await expect(languages).toHaveCount(Object.keys(LANGUAGES).length);
    await expect(languages.first()).toHaveAttribute('aria-pressed', 'false');
    await expect(languages.filter({ hasText: 'English' })).toHaveAttribute('aria-pressed', 'true');
    expect(asked).toContain(`POST /api/tellings/${ids[0]}/voices/en`);
    expect(asked).not.toContain(`GET /api/media/${ids[0]}/voice`);
    await choose(page, 'বাংলা');
    await expect.poll(() => asked).toContain(`GET /api/media/${ids[0]}/voice-bn`);
    await expect(reel(page).locator('.b-cap')).toHaveAttribute('lang', 'bn');
    await expect(reel(page).locator('.b-byline')).toContainText(say.ai);
    // The next one is made before it arrives.
    await expect.poll(() => asked).toContain(`GET /api/media/${ids[1]}/voice-bn`);

    // Only the voice goes back. The words stay in Bengali.
    await link(page, say.language).click();
    await choose(page, say.firstVoice);
    await expect(page.locator('.b-reel:not([inert]) .b-watch')).toHaveAttribute('data-page', 'edge');
    await expect(reel(page).locator('.b-cap')).toHaveAttribute('lang', 'bn');
    await link(page, say.language).click();
    await expect(languages.first()).toHaveAttribute('aria-pressed', 'true');
  });

  test('leaves the languages open when its voice arrives', async ({ page }) => {
    await page.route('**/voices/en', async (route) => {
      await page.waitForTimeout(1000);
      await route.continue();
    });
    await open(page, `/t/${ids[0]}`, ids.slice(1));
    const arrives = page.waitForResponse('**/voices/en');
    await link(page, say.language).click();
    const languages = reel(page).getByRole('group', { name: say.watchIn }).getByRole('button');
    await expect(languages.first()).toBeVisible();
    await arrives;
    // As long as the first reel waits for a voice, and longer.
    await page.waitForTimeout(1000);
    await expect(languages.first()).toBeVisible();
    await choose(page, 'বাংলা');
    await expect(reel(page).locator('.b-watch')).toHaveAttribute('data-page', 'edge');
  });

  for (const button of [say.language, say.more])
    test(`opens what “${button}” shows in the very moment that its voice arrives`, async ({ page }) => {
      const stopped = Promise.withResolvers<void>();
      const arrived = Promise.withResolvers<void>();
      await page.route('**/voices/en', async (route) => {
        const voice = await route.fetch();
        await stopped.promise;
        await route.fulfill({ response: voice });
        arrived.resolve();
      });
      await page.clock.install();
      const asks = page.waitForRequest('**/voices/en');
      await open(page, `/t/${ids[0]}`, ids.slice(1));
      await lands(page, 'Kabir AI');
      await asks;
      // Time stands still from here on: the voice is there, but the video hasn't started again yet.
      // On a busy computer those 50 ms can be over before the clock hears of them.
      await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 50))).toPass();
      stopped.resolve();
      await arrived.promise;
      await page.waitForTimeout(200);
      await link(page, button).click();
      await page.clock.resume();
      await page.waitForTimeout(1000);
      await expect(link(page, button)).toHaveAttribute('aria-expanded', 'true');
    });
});

test('what the teller named hangs below their name at the end', async ({ page, baseURL }, { project }) => {
  const browser = await request.newContext();
  const meena = await new Person(browser, baseURL ?? '').joinAsAi(`hangs-low-${project.name}`, 'Meena AI');
  const id = await meena.tell({ secs: 5, voice: 'own', answer: 'a red kite', audience: 'everyone' });
  await open(page, `/t/${id}`);
  await lands(page, 'Meena AI');
  const card = reel(page).locator('.b-actor:has(.b-card-sides)');
  await expect(card).toBeVisible({ timeout: 15_000 });
  const gap = async () => {
    const [plate, hung] = [await reel(page).locator('.b-byline').boundingBox(), await card.boundingBox()];
    return plate && hung ? hung.y - plate.y - plate.height : Number.NaN;
  };
  await expect.poll(gap).toBeGreaterThan(0);
});

test('no head is behind a long title, on a small phone too', async ({ page, baseURL }, { project }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  const browser = await request.newContext();
  const tara = await new Person(browser, baseURL ?? '').joinAsAi(`long-title-${project.name}`, 'Tara AI');
  // Sherlock Holmes, who is tall, in The Adventure of the Blue Carbuncle.
  const id = await tara.tell({ story: 'sherlock-holmes', part: 701, voice: 'own', audience: 'everyone' });
  await open(page, `/t/${id}`);
  await lands(page, 'Tara AI');
  const plate = await reel(page).locator('.b-byline .who').boundingBox();
  await expect
    .poll(async () => (await reel(page).locator('.b-actor img').first().boundingBox())?.y ?? 0)
    .toBeGreaterThanOrEqual((plate?.y ?? 0) + (plate?.height ?? 0));
});

test('the video fits again after the phone was turned with its page up', async ({ page }) => {
  const share = () =>
    reel(page)
      .locator('.vid')
      .evaluate((video) => video.getBoundingClientRect().width / innerWidth);
  await page.setViewportSize({ width: 734, height: 330 });
  await open(page);
  await lands(page, 'Meera');
  await link(page, say.more).click();
  await expect.poll(share).toBeLessThan(0.5);
  await page.setViewportSize({ width: 390, height: 664 });
  await expect.poll(share).toBeGreaterThan(0.6);
});

test('a reported telling leaves the feed until the owner has looked', async ({ page }) => {
  const reported = await zoya.tell({ audience: 'everyone' });
  await open(page, `/t/${reported}`);
  await lands(page, 'Zoya');
  await link(page, say.more).click();
  await choose(page, say.report);
  await choose(page, say.yes.report);
  await expect(reel(page).getByRole('alert')).toContainText(words.en.trouble.reported[0]);
  expect((await page.request.get(`/api/tellings/${reported}`)).status()).toBe(404);
});

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('the page lies open beside the reels, and the fold opens the next part in the book', async ({
    page,
  }) => {
    await open(page);
    await lands(page, 'Meera');
    const beside = page.locator('.right');
    await expect(page.locator('.b-flap:visible')).toHaveCount(1);
    // Closed while the video tells what is in it, then open at the end of what was told.
    const closed = beside.getByText(part(1), { exact: false });
    await expect(closed).toBeVisible();
    await expect(beside.locator('.last')).toHaveCount(0);
    await expect(beside.locator('.last')).toBeInViewport({ timeout: 20_000 });
    await page.mouse.move(300, 500);
    await page.mouse.down();
    await page.mouse.move(300, 300);
    await page.mouse.up();
    await lands(page, 'Rohan');
    await expect(closed).toBeVisible();
    await beside.getByRole('button', { name: say.next }).click();
    await expect(page).toHaveURL(/\/read\/bade-bhai-sahab\/2/);
    await expect(page.getByRole('button', { name: words.en.read.listen, exact: true })).toBeVisible();
    await page.goBack();
    await lands(page, 'Rohan');
  });

  test('buttons, keys, wheel and the edge of the next reel all lead on', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    const way = (name: string) => page.locator('.b-ways').getByRole('button', { name });
    await expect(way(say.ways.back)).toBeDisabled();
    await way(say.ways.on).click();
    await lands(page, 'Rohan');
    // The button was pressed, and the keys still belong to the feed.
    await page.keyboard.press('ArrowDown');
    await lands(page, 'Zoya');
    await way(say.ways.back).click();
    await lands(page, 'Rohan');
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, -300);
    await lands(page, 'Meera');
    const { x, bottom } = await reel(page).evaluate((el) => {
      const { x, width, bottom } = el.getBoundingClientRect();
      return { x: x + width / 2, bottom };
    });
    await page.mouse.click(x, bottom + 20);
    await lands(page, 'Rohan');
  });

  test('Escape puts the page under the video away', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    await link(page, say.language).click();
    const languages = reel(page).locator('.languages');
    await expect(languages).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(languages).not.toBeInViewport();
  });

  test('a window that changes its size keeps the reel', async ({ page }) => {
    await open(page);
    await lands(page, 'Meera');
    await page.keyboard.press('ArrowDown');
    await page.setViewportSize({ width: 1000, height: 640 });
    await lands(page, 'Rohan');
    await expect(reel(page).locator('.vid')).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 664 });
    await lands(page, 'Rohan');
    await expect(fold(page)).toBeInViewport();
  });
});

test('with less movement a reel is there at once, and the fold leads straight on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await lands(page, 'Meera');
  await page.keyboard.press('ArrowDown');
  await lands(page, 'Rohan');
  await fold(page).click();
  await expect(page).toHaveURL(/\/read\/bade-bhai-sahab\/2/);
});

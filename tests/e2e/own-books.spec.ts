import { ADMIN_KEY } from '../../playwright.config.ts';
import type { MyBook, TellingView } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import { words } from '../../web/words.ts';
import { Finger, turnTo } from './hands.ts';
import { makeEpub } from './made-up-book.ts';
import { speaking } from './made-up-voice.ts';
import { type APIRequestContext, BOOKS, expect, type Locator, type Page, request, test } from './test.ts';

/** A reader tells a section of a book they brought themselves. */

test.use({ launchOptions: { args: speaking({ talk: 6 }) }, locale: 'en-IN' });

const { read: say, tell, shelf, trouble, video, watch, me } = words.en;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slip = (page: Page) => page.locator('.b-paper');
const yes = (page: Page) => page.getByRole('dialog', { name: say.send.first });

const lines = (line: string) => `<p>${line} Nobody saw it, and the road went on.</p>`.repeat(12);
const CHAPTERS = {
  'one.xhtml': `<h2>The Lamp</h2>${lines('Asha took the lamp and left the house.')}`,
  'two.xhtml': `<h2>The River</h2>${lines('She came to the river at night.')}`,
  'three.xhtml': `<h2>Old Words</h2>${lines('She read a psalm.')}`,
  'four.xhtml': `<h2>The Door</h2>${lines('Something obscene was written on the door.')}`,
};

/** Puts a made-up book on the shelf of someone new, and opens it. Returns its id and what was sent to our server. */
async function bring(page: Page, lang = 'en', chapters: Record<string, string> = CHAPTERS) {
  const sent: string[] = [];
  page.on('request', (asked) => {
    const { pathname } = new URL(asked.url());
    if (pathname.startsWith('/api/books')) sent.push(`${asked.method()} ${pathname.replace(/u_\w+/, 'ID')}`);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((consent) => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
    localStorage.setItem('bolbo-consent', consent);
  }, String(CONSENT));
  await page.goto('/books');
  await page.getByLabel(shelf.bring).setInputFiles(makeEpub(chapters, { title: 'My Own Book', lang }));
  await expect(page).toHaveURL(/\/read\/u_[0-9a-f]{32}\/101$/);
  const id = page.url().split('/')[4] ?? '';
  return { id, sent };
}

/** The contents, where one can tell without reading to there first. */
async function tellFromContents(page: Page, chapter: number) {
  await button(page, say.contents).click();
  await slip(page)
    .getByRole('button', { name: say.tellNow })
    .nth(chapter - 1)
    .click();
}

/** What our server knows of the books that this person sent. */
const onServer = async (page: Page): Promise<MyBook[]> => (await page.request.get('/api/books')).json();

/** Talks, skips the question and waits for the video. */
async function talk(page: Page, question = '') {
  await button(page, tell.talk).click();
  await expect(page.getByRole('heading', { name: tell.listening })).toBeVisible();
  await page.waitForTimeout(5000);
  await button(page, tell.done).click();
  await expect(page.getByRole('heading')).toContainText(question);
  await button(page, words.en.answer.skip).click();
  await expect(page.locator('.b-cap b.now')).toBeVisible({ timeout: 15_000 });
}

/** What someone else finds in the feed. */
const inFeed = async (viewer: APIRequestContext, id: string) =>
  ((await (await viewer.get('/api/feed')).json()) as { ids: string[] }).ids.includes(id);

test('from their own book to a video that everyone can see', async ({ page, browser, baseURL }) => {
  const { id: book, sent } = await bring(page);
  await turnTo(page, button(page, say.tellIt));
  expect(sent).toEqual([]);
  await button(page, say.tellIt).click();
  for (const line of say.send.lines) await expect(yes(page)).toContainText(line);
  expect(sent).toEqual([]);
  await button(page, say.send.yes).click();

  await expect(page).toHaveURL(`/tell/${book}/101`);
  await expect(page.getByText(tell.startWith('So there was this house…'))).toBeVisible();
  await expect.poll(async () => (await onServer(page))[0]?.state).toBe('waiting');
  await talk(page, 'What is always in your pocket or your bag?');
  await expect(page.locator('.b-actor').first()).toBeAttached();
  await button(page, video.everyone).click();
  await page.getByLabel(words.en.name.ask).fill('Asha');
  await button(page, words.en.name.ok).click();
  await expect(page.getByText(video.held[1])).toBeVisible();
  await button(page, me.title).click();
  const tile = page.getByRole('button', { name: 'My Own Book, The Lamp' });
  await expect(tile).toContainText(me.short.checking);

  // Until the owner of Bolbo has looked at the book, it is nowhere else.
  const [telling] = (await (await page.request.get('/api/me')).json()).tellings;
  const viewer = await browser.newPage({ locale: 'en-IN' });
  expect((await viewer.request.get(`/api/tellings/${telling.id}`)).status()).toBe(404);
  const owner = await request.newContext({ baseURL, extraHTTPHeaders: { 'x-admin-key': ADMIN_KEY } });
  const approved = await owner.put(`/api/admin/books/${book}`, {
    headers: { origin: baseURL ?? '' },
    data: { state: 'approved' },
  });
  expect(approved.status()).toBe(204);
  expect(await inFeed(viewer.request, telling.id)).toBe(true);
  const view: TellingView = await (await viewer.request.get(`/api/tellings/${telling.id}`)).json();
  expect(view.book).toMatchObject({ title: 'My Own Book', opens: false });

  // They know its name and nothing else, so what comes after it is another video.
  await viewer.goto(`/t/${telling.id}`);
  const reel = viewer.locator('.b-reel:not([inert])');
  await expect(reel.locator('.b-byline')).toContainText('My Own Book, Part 1');
  await expect(reel.locator('.b-flap')).toHaveText(watch.nextVideo);
  await viewer.goto(`/read/${book}/101`);
  await expect(viewer.getByRole('alert')).toContainText(say.noPage);

  // For the one who has the book, the next part is there. Nobody asks them about it again.
  await page.goto(`/t/${telling.id}`);
  await expect(page.locator('.b-reel:not([inert]) .b-byline')).toContainText('My Own Book, The Lamp');
  await expect(page.locator('.b-reel:not([inert]) .b-flap')).toHaveText(watch.next);
  await page.goto(`/read/${book}/101`);
  await tellFromContents(page, 2);
  await expect(page).toHaveURL(`/tell/${book}/201`);
  await expect(button(page, tell.talk)).toBeVisible();
  expect(sent.filter((what) => what.startsWith('POST /api/books/ID/sections'))).toEqual([
    'POST /api/books/ID/sections/101',
    'POST /api/books/ID/sections/201',
  ]);
  await viewer.close();
});

test('a phone that closed its database in the background opens it again', async ({ page }) => {
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (...asked) => {
      const request = open(...asked);
      request.addEventListener('success', () =>
        document.addEventListener('close-it', () => request.result.close()),
      );
      return request;
    };
  });
  await bring(page);
  await page.evaluate(() => document.dispatchEvent(new Event('close-it')));
  await button(page, say.contents).click();
  await slip(page).getByRole('button', { name: 'The River' }).click();
  await expect(page.getByText('She came to the river at night.').first()).toBeVisible();
});

test('a book that names its language in words can be told too', async ({ page }) => {
  await bring(page, 'English');
  await tellFromContents(page, 1);
  await button(page, say.send.yes).click();
  await expect(button(page, tell.talk)).toBeVisible();
});

test('whoever says no goes on reading, and nothing leaves the phone', async ({ page }) => {
  const { id, sent } = await bring(page);
  await tellFromContents(page, 1);
  await button(page, say.send.no).click();
  await expect(yes(page)).toBeHidden();
  await expect(page).toHaveURL(`/read/${id}/101`);

  await button(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(yes(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(yes(page)).toBeHidden();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'en');
  await page.keyboard.press('Escape');
  await expect(slip(page)).toBeHidden();

  const line = page.getByText('Asha took the lamp and left the house.').first();
  const asha = async () => (await Finger.on(page)).hold(line);
  const card = page.getByRole('complementary', { name: 'Asha' });
  await asha();
  await button(page, say.translateIt).click();
  await button(page, say.send.no).click();
  await expect(card.locator('.answer')).toBeHidden();
  await expect(button(page, say.meaning('Asha'))).toBeVisible();

  // The addresses of the screens for telling and talking are no way around it.
  for (const screen of ['tell', 'meet']) {
    await page.goto(`/${screen}/${id}/101`);
    await expect(page).toHaveURL(`/read/${id}/101`);
  }
  await expect(line).toBeVisible();
  expect(sent).toEqual([]);

  // One yes is for all of it.
  await asha();
  await button(page, say.meaning('Asha')).click();
  await button(page, say.send.yes).click();
  await expect(card.locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
  await button(page, say.translateIt).click();
  await expect(card.locator('.answer')).toHaveText(/\p{Script=Devanagari}/u);
});

test('a connection that breaks off goes on where it was, and sends nothing twice', async ({ page }) => {
  const { sent } = await bring(page);
  let arrived = 0;
  await page.route('**/api/books/*/chapters/*', (route) =>
    ++arrived > 1 ? route.abort() : route.continue(),
  );
  // The chapter they want to tell goes first.
  await tellFromContents(page, 2);
  await button(page, say.send.yes).click();
  await expect(button(page, tell.talk)).toBeVisible();
  await button(page, words.en.close).click();
  await tellFromContents(page, 4);
  await expect(page.getByText(trouble.offline[0])).toBeVisible();
  expect((await onServer(page))[0]?.state).toBe('sending');

  // Opened again later, on a better connection. A page that is still open would go on by itself.
  await page.goto('about:blank');
  sent.length = 0;
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto('/books');
  await expect.poll(async () => (await onServer(page))[0]?.state).toBe('waiting');
  expect(sent.filter((what) => !what.startsWith('GET'))).toEqual([
    'POST /api/books',
    'PUT /api/books/ID/chapters/1',
    'PUT /api/books/ID/chapters/3',
    'PUT /api/books/ID/chapters/4',
  ]);
  await page.reload();
  await expect(page.locator('.b-books > li')).toHaveCount(BOOKS + 1);
  expect(sent.filter((what) => what.startsWith('PUT'))).toHaveLength(3);
});

test('holy text is only read, and what is not for everyone stays in the family', async ({
  page,
  browser,
  baseURL,
}) => {
  await bring(page);
  await tellFromContents(page, 3);
  await button(page, say.send.yes).click();
  await expect(page.getByRole('alert')).toContainText(tell.ready.readOnly.part[0]);
  await button(page, say.goOn).click();
  await button(page, say.contents).click();
  await expect(slip(page).getByRole('button', { name: say.tellNow })).toHaveCount(3);
  await button(page, say.contents).click();

  await tellFromContents(page, 3);
  await expect(page.getByRole('alert')).toContainText(tell.ready.onlyFamily[1]);
  await button(page, tell.ready.anyway).click();
  await talk(page);
  await expect(button(page, video.family)).toBeEnabled({ timeout: 15_000 });
  await expect(button(page, video.everyone)).toBeHidden();

  // The same when they come back to it later.
  await button(page, words.en.close).click();
  await page.getByRole('button', { name: 'My Own Book, The Door' }).click();
  await expect(button(page, video.family)).toBeVisible();
  await expect(button(page, video.everyone)).toBeHidden();
  await button(page, video.family).click();
  await page.getByLabel(words.en.name.ask).fill('Asha');
  await button(page, words.en.name.ok).click();
  await expect(page).toHaveURL('/family');

  // The family sees which book it was, and is asked the same question.
  const link = await page.request.post('/api/family/link', {
    headers: { origin: baseURL ?? '' },
    data: { fresh: false },
  });
  const relative = await browser.newPage({ locale: 'en-IN' });
  await relative.goto(`/f#${(await link.json()).token}`);
  await expect(relative.getByLabel('My Own Book, Chapter 4').first()).toBeAttached();
  await button(relative, words.en.family.join).click();
  await relative.getByLabel(words.en.name.ask).fill('Meera');
  await button(relative, words.en.name.ok).click();
  await expect(
    relative.getByRole('heading', { name: 'Which piece of clothing would you never give away?' }),
  ).toBeVisible();
  await relative.close();
});

test('a book that leaves the shelf leaves our server, and its videos keep their name', async ({ page }) => {
  const { id } = await bring(page);
  await tellFromContents(page, 1);
  await button(page, say.send.yes).click();
  await talk(page);
  await expect(button(page, video.family)).toBeEnabled({ timeout: 15_000 });
  await page.goto('/books');
  const remove = async () => {
    await button(page, shelf.remove).click();
    await expect(page.getByRole('alert')).toContainText(shelf.sure.sent);
    await button(page, shelf.sure.yes).click();
  };
  // Without a connection it stays in both places.
  await page.route('**/api/books/*', (route) => route.abort());
  await remove();
  await expect(page.getByRole('alert')).toContainText(trouble.offline[0]);
  await page.unrouteAll();
  await button(page, trouble.again).click();
  await button(page, shelf.sure.yes).click();
  await expect(page.locator('.b-books > li')).toHaveCount(BOOKS - 1);
  expect(await onServer(page)).toEqual([]);
  expect((await page.request.get(`/api/books/${id}`)).status()).toBe(404);

  await page.goto('/me');
  await expect(page.getByRole('button', { name: 'My Own Book, Part 1' })).toBeVisible();
});

test('after “Delete everything” they are asked again', async ({ page }) => {
  await bring(page);
  await button(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await button(page, say.send.yes).click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'hi');
  await tellFromContents(page, 1);
  await talk(page);
  await page.goto('/me');
  await button(page, me.deleteAll).click();
  await button(page, me.delete).click();
  await expect(page.getByText(me.none)).toBeVisible();
  expect(await onServer(page)).toEqual([]);

  await page.goto('/');
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'en');
  await tellFromContents(page, 1);
  await expect(yes(page)).toBeVisible();
});

test('three books are enough, but those that this phone has lost make way', async ({ page }) => {
  await bring(page);
  const lost = Array.from({ length: 3 }, () => `u_${crypto.randomUUID().replaceAll('-', '')}`);
  await page.evaluate(async (ids) => {
    const send = (path: string, data: object) =>
      fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
    await send('/api/me', {});
    for (const id of ids)
      await send('/api/books', {
        id,
        title: 'Lost',
        author: '',
        lang: 'en',
        chapters: [{ title: '', words: 9 }],
        sections: [{ n: 101, from: [0, 0], words: 9 }],
      });
  }, lost);
  expect(await onServer(page)).toHaveLength(3);

  // As when all three are on the shelf.
  const theirs = (await onServer(page)).map((book) => ({ ...book, id: page.url().split('/')[4] }));
  await page.route('**/api/books', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 429, json: { error: 'books' } })
      : route.fulfill({ json: theirs }),
  );
  await tellFromContents(page, 1);
  await button(page, say.send.yes).click();
  await expect(page.getByRole('alert')).toContainText(trouble.books[0]);
  await expect(button(page, words.en.places.books)).toBeVisible();
  await page.unrouteAll();
  await page.goBack();

  await tellFromContents(page, 1);
  await expect(button(page, tell.talk)).toBeVisible();
  expect((await onServer(page)).map(({ title }) => title)).toEqual(['My Own Book']);
});

test('an animal that talks is on a phone’s screen with its head', async ({ page }) => {
  const name = { en: 'Akela', hi: 'अकेला' };
  const guests = ['p1', 'p2'].map((id) => ({ id, name, picture: 'animal-stand', h: 26 }));
  await page.route(/\/meet\/u_\w+\/101$/, (route) => route.fulfill({ json: { guests, never: false } }));
  await bring(page);
  await turnTo(page, button(page, words.en.meet.some));
  await button(page, words.en.meet.some).click();
  await button(page, say.send.yes).click();
  const isAllThere = async (box: Locator) => {
    const [around, animal] = [await box.boundingBox(), await box.locator('img').last().boundingBox()];
    if (!around || !animal) throw new Error('Nobody is there');
    expect(animal.width).toBeLessThanOrEqual(around.width + 1);
    expect(animal.x + animal.width).toBeLessThanOrEqual(around.x + around.width + 1);
  };
  await expect(page.locator('.stands img').last()).toBeVisible();
  await isAllThere(page.locator('.stands').first());
  await button(page, 'Akela').first().click();
  await expect(page.locator('.b-guest img').last()).toBeVisible();
  await isAllThere(page.locator('.b-guest'));
});

test('the people in their own book talk with them, and ask later what they remember', async ({ page }) => {
  const { meet, remember } = words.en;
  const says = page.locator('.says');
  const { id, sent } = await bring(page, 'en', {
    'one.xhtml': `<h2>The Needle</h2>${lines('They asked Mira for a thread, and Mira gave it.')}`,
    'two.xhtml': `<h2>The Road</h2>${lines('It rained.')}`,
  });
  await turnTo(page, button(page, meet.some));
  expect(sent).toEqual([]);
  await button(page, meet.some).click();
  for (const line of say.send.lines) await expect(yes(page)).toContainText(line);
  await button(page, say.send.yes).click();

  await expect(page).toHaveURL(`/meet/${id}/101`);
  await expect(says).toHaveText('Hello, did you like it?');
  await expect(page.getByRole('heading')).toHaveText('Mira');
  await expect(page.locator('.b-guest img').last()).toBeVisible();
  await button(page, meet.type).click();
  await page.getByRole('textbox').fill('What are you sewing?');
  await page.getByRole('textbox').press('Enter');
  await expect(says).toHaveText(/ 1 /);

  // From now on this phone knows who is there.
  await button(page, words.en.close).click();
  await expect(button(page, meet.one('Mira'))).toBeAttached();
  await page.goto('/books');
  await button(page, remember.enter).click();
  await expect(says).toHaveText('What was in the jar?');

  // Where nobody is, it says so once, and then the button is gone.
  await page.goto(`/meet/${id}/201`);
  await expect(page.getByRole('alert')).toContainText(meet.nobody[0]);
  await button(page, say.goOn).click();
  await expect(page).toHaveURL(`/read/${id}/201`);
  await expect(button(page, say.tellIt)).toBeAttached();
  await expect(button(page, meet.some)).toHaveCount(0);
});

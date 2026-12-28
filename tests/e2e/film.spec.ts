import { words } from '../../web/words.ts';
import { Person } from './person.ts';
import { expect, type Page, request, test } from './test.ts';

const { film: say, watch, part, me } = words.en;
const TITLE = 'Bade Bhai Sahab';

/** Meera, who told all of a short story, and Zoya, a computer who told the beginning of a long one. */
let meera = '';
let zoya = '';
let reel = '';

test.beforeAll(async ({ baseURL }, { project }) => {
  const someone = async () => new Person(await request.newContext(), baseURL ?? '');
  const [person, ai] = [await (await someone()).join('Meera'), await someone()];
  await ai.joinAsAi(`film-${project.name}`, 'Zoya');
  const tell = { secs: 3, voice: 'own', audience: 'everyone' } as const;
  for (const n of [3, 1, 2]) reel = await person.tell({ ...tell, part: n });
  for (const n of [101, 102]) await ai.tell({ ...tell, story: 'alice', part: n });
  meera = `/film/${(await person.me()).id}/bade-bhai-sahab`;
  zoya = `/film/${(await ai.me()).id}/alice`;
});

const fold = (page: Page) => page.locator('.b-flap');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The name on the plate, which is there for as long as a part plays. */
const plays = (page: Page, n: number) =>
  expect(page.locator('.part:not([inert]) .b-byline span')).toHaveText(part(n), { timeout: 15_000 });
const plate = (page: Page) => page.locator('.poster .plate b');

test('plays one part after the other, and then everyone bows', async ({ page }) => {
  const heard: string[] = [];
  page.on('request', (sent) => {
    if (sent.url().endsWith('/watched')) heard.push(sent.url());
  });
  await page.goto(meera);
  await expect(page.getByRole('heading', { name: TITLE })).toBeFocused();
  await expect(plate(page)).toHaveText(TITLE);
  // The big one and the small one, side by side.
  await expect(page.locator('.poster .b-actor')).toHaveCount(2);
  await expect(page.locator('.b-cap:visible')).toHaveCount(0);

  await fold(page).click();
  await expect(page.locator('.card')).toHaveText(part(1));
  for (const n of [1, 2, 3]) await plays(page, n);
  await expect(plate(page)).toHaveText(say.end, { timeout: 15_000 });
  await expect(page.locator('.poster')).toContainText(say.teller('Meera'));
  await expect(page.locator('.poster .b-actor:visible')).toHaveCount(2);
  // Each of the three counts as watched.
  expect(new Set(heard).size).toBe(3);

  await button(page, say.again).click();
  await plays(page, 1);
  await fold(page).click();
  await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
});

test('goes to another part, and shows the choices when it is paused', async ({ page }) => {
  await page.goto(meera);
  await page.locator('.poster .plate').click();
  await plays(page, 1);
  await expect(button(page, watch.language)).toHaveCount(0);
  await button(page, part(3)).click();
  await plays(page, 3);
  await expect(button(page, part(3))).toHaveAttribute('aria-current', 'true');
  // It plays once the card is gone.
  await expect(page.locator('.card')).toHaveCount(0);
  await page.locator('.part:not([inert]) .b-stage').click();
  await expect(page.locator('.part:not([inert]) .b-play')).toBeVisible();
  await expect(button(page, watch.language)).toBeVisible();
  await page.locator('.part:not([inert]) .b-stage').click();
  await expect(button(page, watch.language)).toHaveCount(0);
});

test('is in one language from the first part to the last', async ({ page }) => {
  await page.goto(zoya);
  await expect(page.locator('.poster')).toContainText(watch.ai);
  const both = Promise.all(
    [1, 2].map((n) => {
      let seen = 0;
      return page.waitForRequest((sent) => /\/(voices|subtitles)\/ta$/.test(sent.url()) && ++seen === n);
    }),
  );
  await button(page, watch.language).click();
  await button(page, 'தமிழ்').click();
  await both;
  await fold(page).click();
  await expect(page.locator('.part:not([inert]) .b-byline')).toContainText(watch.translated, {
    timeout: 15_000,
  });
  await expect(page.locator('.part:not([inert]) .b-cap')).toHaveAttribute('lang', /^ta/);
  // The book goes on where nobody has told it.
  await expect(plate(page)).toHaveText(say.soFar, { timeout: 25_000 });
  await expect(fold(page)).toHaveText(watch.next);
  await fold(page).click();
  await expect(page).toHaveURL('/read/alice/103');
});

test('is found on the shelf and under each of its reels', async ({ page }) => {
  await page.goto('/books');
  await page.locator('.b-films button', { hasText: 'Zoya' }).first().click();
  await expect(plate(page)).toBeVisible();
  await button(page, words.en.close).click();
  await expect(page).toHaveURL('/books');

  await page.goto(`/t/${reel}`);
  const here = page.locator('.b-reel:not([inert])');
  await here.getByRole('button', { name: watch.more, exact: true }).click();
  const film = here.getByRole('button', { name: say.enter(3) });
  // Once the page is up. Before that, Playwright would scroll to the button, and so to the next reel.
  await expect(film).toBeInViewport({ ratio: 1 });
  await film.click();
  await expect(page).toHaveURL(meera);
});

test('is on the page of whoever told it, and gone when a part of two is deleted', async ({
  page,
  baseURL,
}) => {
  const person = await new Person(page.request, baseURL ?? '').join('Rohan');
  const [first = ''] = [await person.tell({ part: 1, audience: 'everyone' })];
  await person.tell({ part: 2, audience: 'everyone' });
  await page.goto('/me');
  await page.getByRole('button', { name: say.yours(TITLE) }).click();
  await expect(page.locator('.poster')).toContainText(say.by(me.you));
  await expect(button(page, watch.follow)).toHaveCount(0);
  await page.request.delete(`/api/tellings/${first}`, { headers: { origin: baseURL ?? '' } });
  await page.reload();
  await expect(page.getByText(words.en.trouble.gone[0])).toBeVisible();
});

for (const [name, width, height] of [
  ['a small phone', 320, 568],
  ['a phone on its side', 740, 360],
  ['a phone with large text', 197, 330],
  ['a small laptop', 1024, 600],
] as const)
  test(`has room for its title and its button on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(zoya);
    await expect(page.locator('.poster .b-actor').first()).toBeAttached();
    const inside = async (selector: string) => {
      const box = await page.locator(selector).boundingBox();
      return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height;
    };
    for (const what of ['.poster .plate', '.b-film .close', '.b-film .b-flap'])
      expect(await inside(what), what).toBe(true);
    // A tap on them reaches them, so nothing lies on top.
    for (const what of [button(page, words.en.close), button(page, watch.language), fold(page)])
      await what.click({ trial: true });
    await button(page, watch.language).click();
    await button(page, 'ଓଡ଼ିଆ').click();
    await fold(page).click();
    await expect(page.locator('.part:not([inert]) .b-cap')).toBeVisible({ timeout: 15_000 });
  });

test('stays clear of the camera of a phone on its side, and of the heads', async ({ page }) => {
  await page.setViewportSize({ width: 852, height: 393 });
  const camera = 59;
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: camera, right: camera } });
  await page.goto(zoya);
  const boxOf = async (selector: string) => {
    const box = await page.locator(selector).first().boundingBox();
    return box ?? { x: 0, y: 0, width: 0, height: 0 };
  };
  await expect(page.locator('.poster .b-actor').first()).toBeAttached();
  expect((await boxOf('.poster .plate')).x).toBeGreaterThanOrEqual(camera);
  await fold(page).click();
  // All that the plate can say.
  await expect(page.locator('.part:not([inert]) .who')).toContainText(watch.translated, { timeout: 15_000 });
  const name = await boxOf('.part:not([inert]) .b-byline .who');
  expect(name.x).toBeGreaterThanOrEqual(camera);
  expect(name.x + name.width).toBeLessThan((await boxOf('.b-film .close')).x);
  const puppet = page.locator('.part:not([inert]) .b-actor:visible img').first();
  await expect(puppet).toBeVisible();
  expect((await puppet.boundingBox())?.y).toBeGreaterThanOrEqual(name.y + name.height);
});

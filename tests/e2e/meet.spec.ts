import { words } from '../../web/words.ts';
import { turnTo } from './hands.ts';
import { speaking } from './made-up-voice.ts';
import { expect, type Page, test } from './test.ts';

/** Talking with someone from a book, at the end of a section. */

test.use({ launchOptions: { args: speaking({ talk: 3, pause: 1 }) }, locale: 'en-IN' });

const { meet, tell, read } = words.en;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const says = (page: Page) => page.locator('.says');
/** The picture of someone. It stays hidden until it is there. */
const drawn = (page: Page, where: string) => page.locator(`${where} img:not(.sh)`);

async function open(page: Page, path: string) {
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
  });
  await page.goto(path);
}

async function type(page: Page, line: string) {
  await page.getByRole('textbox').fill(line);
  await page.getByRole('textbox').press('Enter');
}

test('a reader talks with Alice at the end of a section, aloud and in writing, and reads on', async ({
  page,
}) => {
  await open(page, '/read/alice/101');
  const talk = button(page, meet.one('Alice')).first();
  await turnTo(page, talk);
  await talk.click();
  await expect(says(page)).toHaveText('Hello, did you like it?');
  await expect(drawn(page, '.b-guest')).toBeVisible();
  await expect(page.getByText(meet.honest)).toBeVisible();

  // Asked once, before the microphone opens.
  await button(page, tell.talk).click();
  await expect(page.getByText(meet.agree)).toBeVisible();
  await button(page, tell.agree.yes).click();
  await expect(button(page, tell.done)).toBeVisible();
  await page.waitForTimeout(2500);
  await button(page, tell.done).click();
  // The made-up Saaras hears Hindi, so she answers in Hindi.
  await expect(says(page)).toHaveAttribute('lang', 'hi');
  await expect(says(page)).toHaveText(/ 1 /);

  await button(page, meet.type).click();
  for (const turn of [2, 3, 4, 5]) {
    await type(page, 'Were you scared?');
    await expect(says(page)).toHaveText(new RegExp(` ${turn} `));
  }
  await type(page, 'Goodbye.');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(button(page, read.tellIt)).toBeVisible();
  await button(page, read.goOn).click();
  await expect(page).toHaveURL(/\/read\/alice\/102/);
});

test('whoever can be talked with is seen, also by someone who has not watched anything yet', async ({
  page,
}) => {
  await open(page, '/meet/sherlock-holmes/801');
  await expect(drawn(page, '.stands')).toHaveCount(2);
  for (const one of await drawn(page, '.stands').all()) await expect(one).toBeVisible();
  await page.getByRole('button', { name: 'Dr. Watson' }).click();
  await expect(drawn(page, '.b-guest')).toBeVisible();
});

test('someone in danger gets the numbers of people who listen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bolbo-talk-consent', '1'));
  await open(page, '/meet/sherlock-holmes/101');
  await page.locator('.b-guests button').first().click();
  await button(page, meet.type).click();
  await type(page, 'I want to die.');
  await expect(page.getByRole('link', { name: meet.call('14416') })).toHaveAttribute('href', 'tel:14416');
  await expect(page.getByRole('link', { name: meet.call('112') })).toBeVisible();
  await expect(button(page, read.tellIt)).toHaveCount(0);
});

test('what failed can be said again', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bolbo-talk-consent', '1'));
  await open(page, '/meet/alice/101');
  await button(page, meet.type).click();
  await page.route('**/api/meet/**', (route) => route.abort());
  await type(page, 'Were you scared?');
  const again = page.getByRole('button', { name: words.en.trouble.again });
  await expect(again).toBeVisible();
  await page.unroute('**/api/meet/**');
  await again.click();
  await expect(says(page)).toHaveText(/ 1 /);
});

test('after a long answer the way back to talking is still on a phone’s screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('bolbo-talk-consent', '1'));
  await open(page, '/meet/alice/101');
  await button(page, meet.type).click();
  const long =
    'I was a little scared, and I still am, because nobody has told me how far it goes down. '.repeat(3);
  await page.route('**/api/meet/**', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), says: long } });
  });
  await type(page, 'Were you scared?');
  await expect(says(page)).toHaveText(long.trim());
  await expect(button(page, meet.aloud)).toBeInViewport({ ratio: 0.99 });
  // They are still large enough to be somebody.
  const height = await page.locator('.b-guest').evaluate((guest) => guest.clientHeight);
  expect(height).toBeGreaterThan(200);
});

for (const size of [
  { width: 197, height: 330 }, // a phone at 200%, between the bars of the browser
  { width: 320, height: 568 },
  { width: 1280, height: 760 },
]) {
  test(`everything can be reached at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => localStorage.setItem('bolbo-talk-consent', '1'));
    await open(page, '/meet/alice/101');
    await expect(says(page)).toHaveText('Hello, did you like it?');
    for (const name of [tell.talk, meet.type]) {
      await button(page, name).scrollIntoViewIfNeeded();
      await expect(button(page, name)).toBeInViewport({ ratio: 0.99 });
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(size.width);
  });
}

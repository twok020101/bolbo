import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';
import { Person } from './person.ts';

/** Your page, your family and the link you send them. */

const HOME = `http://localhost:${process.env.PORT ?? '5173'}`;

/** A person with a browser of their own. */
class Reader extends Person {
  constructor(readonly context: BrowserContext) {
    super(context.request, HOME);
  }
}

async function newcomer(browser: Browser): Promise<Reader> {
  const context = await browser.newContext({
    locale: 'en-IN',
    permissions: ['microphone', 'clipboard-read', 'clipboard-write'],
  });
  return new Reader(context);
}

const three = (browser: Browser) => Promise.all([newcomer(browser), newcomer(browser), newcomer(browser)]);

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
/** Cards on the string of a family video. */
const cards = (page: Page) => page.locator('.b-peg:visible');

async function open(person: Reader, path: string): Promise<Page> {
  const page = await person.context.newPage();
  await page.goto(HOME + path);
  return page;
}

/** Sends the family link the way a computer does, which is to copy it. */
async function copiedLink(page: Page): Promise<string> {
  await button(page, 'Send to family').click();
  await expect(page.getByRole('status')).toContainText('Link copied');
  return page.evaluate(() => navigator.clipboard.readText());
}

test('someone who has told nothing is shown the book', async ({ browser }) => {
  const page = await open(await newcomer(browser), '/me');
  await expect(page.getByRole('heading', { name: 'Your stories' })).toBeFocused();
  await expect(page.getByText('You haven’t told a story yet.')).toBeVisible();
  await expect(button(page, 'Delete everything')).toHaveCount(0);
  await button(page, 'Read Part 1').click();
  await expect(page).toHaveURL(/\/read\/bade-bhai-sahab\/1$/);
});

test('a page shows real hearts, who is waiting, and what is not posted yet', async ({ browser }) => {
  const [teller, first, second] = await three(browser);
  await teller.join('Asha');
  const liked = await teller.tell({ audience: 'everyone' });
  await second.join();
  await second.tap('heart', liked);
  await first.join('Meera');
  await first.tap('heart', liked);
  await first.tap('ask', liked);

  const page = await open(teller, '/me');
  await expect(page.getByText('Part 1 is told.')).toBeVisible();
  await expect(page.getByText('Meera and 1 other liked your Part 1')).toBeVisible();
  await expect(page.getByText('Someone is waiting for Part 2')).toBeVisible();
  await expect(button(page, 'Bade Bhai Sahab, Part 1 2 hearts')).toBeVisible();

  const kept = await teller.tell({ part: 2 });
  await page.reload();
  await expect(page.getByText('Part 2 isn’t posted yet.')).toBeVisible();
  await button(page, /Part 2 Not posted yet/).click();
  await expect(page).toHaveURL(new RegExp(kept));
  await button(page, 'Everyone').click();
  await expect(page.getByText('Part 2 is told.')).toBeVisible();

  await button(page, 'Delete everything').click();
  await expect(page.getByRole('alert')).toContainText('within 30 days');
  await button(page, 'Delete').click();
  await expect(page.getByText('You haven’t told a story yet.')).toBeVisible();
});

test('a telling that is not posted can be watched first, and Close goes back', async ({ browser }) => {
  const teller = await newcomer(browser);
  await teller.join('Asha');
  const id = await teller.tell();
  const page = await open(teller, '/me');
  await button(page, /Not posted yet/).click();
  await expect(page.locator('.b-stage .b-actor').first()).toBeVisible();

  await button(page, 'Close').click();
  await expect(page.getByRole('heading', { name: 'Your stories' })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(id));

  // Someone who opened its address has nowhere to go back to.
  await page.goto('about:blank');
  await page.goto(`${HOME}/me/${id}`);
  await button(page, 'Close').click();
  await expect(page).toHaveURL(/\/me$/);
});

test('with large text, every button can still be read and pressed', async ({ browser }) => {
  const teller = await newcomer(browser);
  await teller.join('Asha');
  await teller.tell({ audience: 'family' });
  const id = await teller.tell({ part: 2 });
  const page = await teller.context.newPage();
  await page.setViewportSize({ width: 195, height: 422 }); // a phone at 200%
  for (const [path, seen] of [
    ['/me', 'Delete everything'],
    [`/me/${id}`, 'Only family'],
    ['/family', 'Send to family'],
  ] as const) {
    await page.goto(HOME + path);
    await expect(button(page, seen)).toBeVisible();
    for (const each of await page.getByRole('button').all()) {
      await each.click({ trial: true });
      await expect(each).toBeInViewport({ ratio: 0.99 });
    }
  }
});

test('a telling that is not posted asks for a name, and can be deleted', async ({ browser }) => {
  const teller = await newcomer(browser);
  await teller.join();
  const [family, unwanted] = [await teller.tell(), await teller.tell()];

  const page = await open(teller, `/me/${unwanted}`);
  await button(page, 'Delete').click();
  await expect(page.getByText('Delete this telling?')).toBeVisible();
  await button(page, 'Delete').click();
  await expect(page.locator('.b-tile')).toHaveCount(1);

  await page.goto(`${HOME}/me/${family}`);
  await button(page, 'Only family').click();
  await page.getByLabel('Post as').fill('Asha');
  await button(page, 'OK').click();
  await expect(page.getByRole('heading', { name: 'Your family' })).toBeVisible();
});

test('a relative watches, answers and joins the film, until there is a new link', async ({ browser }) => {
  const [teller, uncle, stranger] = await three(browser);
  await teller.join('Asha');
  const id = await teller.tell({ answer: 'पतंग', audience: 'family' });
  const page = await open(teller, '/family');
  const link = await copiedLink(page);

  await stranger.join();
  for (const what of [`tellings/${id}`, `tellings/${id}/answers`, `media/${id}/voice`]) {
    expect((await stranger.context.request.get(`${HOME}/api/${what}`)).status()).toBe(404);
  }
  const guessed = await open(stranger, '/f#not-a-real-link');
  await expect(guessed.getByText('This link doesn’t open any more.')).toBeVisible();

  const phone = await open(uncle, link.replace(HOME, ''));
  await expect(phone.getByRole('heading', { name: 'Asha asks' })).toBeVisible();
  await expect(button(phone, 'Bade Bhai Sahab, Part 1')).toBeVisible();
  await button(phone, 'Answer too').click();
  await phone.getByLabel('Post as').fill('Papa');
  await button(phone, 'OK').click();
  await button(phone, 'Type it').click();
  await button(phone, 'I agree').click();
  await phone.getByLabel(/What did you do/).fill('cricket');
  let refused = 0;
  await phone.route('**/make', (route) =>
    ++refused > 2 ? route.continue() : route.fulfill({ status: 502, json: { error: 'failed' } }),
  );
  await button(phone, 'OK').click();
  await button(phone, 'Try again').click();
  await expect(phone.getByRole('heading', { name: 'Your family' })).toBeVisible({ timeout: 20_000 });
  await expect(cards(phone)).toHaveCount(2);
  await expect(cards(phone).last()).toContainText(/cricket.*You/);
  expect(await phone.evaluate(() => location.href)).toBe(link);

  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).last()).toContainText('Papa');

  await button(page, 'New link').click();
  await expect(page.getByRole('alert')).toContainText('The old one stops working');
  await button(page, 'New link').click();
  await expect(page.getByRole('status')).toContainText('The old link is closed');
  expect(await copiedLink(page)).not.toBe(link);
  await phone.reload();
  await expect(phone.getByText('This link doesn’t open any more.')).toBeVisible();
});

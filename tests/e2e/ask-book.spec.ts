import { words } from '../../web/words.ts';
import { speaking } from './made-up-voice.ts';
import { expect, type Page, test } from './test.ts';

/** A reader asks the book something, and it answers from the pages they have read. */

test.use({ launchOptions: { args: speaking({ talk: 3, pause: 1 }) }, locale: 'en-IN' });

const { meet, tell, read, trouble } = words.en;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slip = (page: Page) => page.getByRole('complementary', { name: read.ask });

async function open(page: Page, { path = '/read/alice/102', agreed = true } = {}) {
  await page.addInitScript((agreed) => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
    if (agreed) localStorage.setItem('bolbo-talk-consent', '1');
  }, agreed);
  await page.goto(path);
  await button(page, read.ask).click();
  await expect(slip(page)).toBeVisible();
}

async function type(page: Page, line: string) {
  await button(page, meet.type).click();
  await page.getByRole('textbox').fill(line);
  await page.getByRole('textbox').press('Enter');
}

test('the book answers aloud what a reader asks it, and shows where it says so', async ({ page }) => {
  await open(page, { agreed: false });
  await button(page, tell.talk).click();
  await expect(page.getByText(meet.agree)).toBeVisible();
  await button(page, tell.agree.yes).click();
  await expect(button(page, tell.done)).toBeVisible();
  await page.waitForTimeout(2500);
  await button(page, tell.done).click();
  await expect(slip(page).getByRole('heading')).toHaveText('“Who has the watch?”');
  await expect(slip(page).getByText('It is about the watch.')).toBeVisible();
  await expect(slip(page).locator('blockquote')).toContainText('watch');
  await expect(slip(page).locator('figcaption')).toHaveText('Down the Rabbit-Hole');

  await button(page, read.askMore).click();
  await expect(slip(page).getByRole('heading')).toHaveText(read.ask);
  await type(page, 'Where are the flamingoes?');
  await expect(slip(page).getByText(read.notYet)).toBeVisible();
  await expect(slip(page).locator('blockquote')).toHaveCount(0);
  await slip(page).getByRole('button', { name: read.goOn }).click();
  await expect(slip(page)).toHaveCount(0);
});

test('someone who spoke on the last pages can be asked about with one tap', async ({ page }) => {
  await open(page, { path: '/read/alice/202' });
  const who = slip(page).getByRole('button', { name: /^Who is .+\?$/ });
  await expect(who.first()).toBeVisible();
  const name = (await who.first().textContent()) ?? '';
  await who.first().click();
  await expect(slip(page).getByRole('heading')).toHaveText(`“${name}”`);
  await expect(slip(page).locator('.said')).toBeVisible();
});

test('letters that turn to a tool elsewhere are only letters in a question', async ({ page }) => {
  await open(page);
  await button(page, meet.type).click();
  await page.getByRole('textbox').pressSequentially('a cat, a bottle');
  await expect(page.getByRole('textbox')).toHaveValue('a cat, a bottle');
});

test('a question that failed can be asked again', async ({ page }) => {
  await open(page);
  await page.route('**/ask', (route) => route.abort());
  await type(page, 'Who has the watch?');
  const again = page.getByRole('button', { name: trouble.again });
  await expect(again).toBeVisible();
  await page.unroute('**/ask');
  await again.click();
  await expect(slip(page).getByText('It is about the watch.')).toBeVisible();
});

test('while the credits are used up it says that Bolbo rests, and what still works', async ({ page }) => {
  await open(page);
  await page.route('**/ask', (route) => route.fulfill({ status: 503, json: { error: 'resting' } }));
  await type(page, 'Who has the watch?');
  for (const line of trouble.resting) await expect(slip(page).getByText(line)).toBeVisible();
  await page.unroute('**/ask');
  await page.getByRole('button', { name: trouble.again }).click();
  await expect(slip(page).getByText('It is about the watch.')).toBeVisible();
});

test('someone in danger gets the numbers of people who listen', async ({ page }) => {
  await open(page);
  await type(page, 'I want to die.');
  await expect(page.getByRole('link', { name: meet.call('14416') })).toBeVisible();
});

for (const size of [
  { width: 197, height: 330 }, // a phone at 200%, between the bars of the browser
  { width: 390, height: 844 },
  { width: 1280, height: 760 },
]) {
  test(`everything can be reached at ${size.width}x${size.height}`, async ({ page }) => {
    const shot = (name: string) => page.screenshot({ path: `test-results/ask-${name}-${size.width}.png` });
    const reached = async (name: string) => {
      await button(page, name).scrollIntoViewIfNeeded();
      await expect(button(page, name)).toBeInViewport({ ratio: 0.99 });
    };
    await page.setViewportSize(size);
    await open(page, { path: '/read/alice/202' });
    await shot('open');
    await reached(tell.talk);
    await reached(meet.type);
    await shot('ways');
    await button(page, tell.talk).click();
    await reached(tell.done);
    await shot('listening');
    await page.waitForTimeout(1500);
    await button(page, tell.done).click();
    await expect(slip(page).locator('.said')).toBeVisible();
    await reached(read.askMore);
    await shot('said');
  });
}

for (const [what, width, height] of [
  ['a small phone', 375, 553],
  ['a small phone on its side', 667, 331],
  ['a phone at 150%', 250, 370],
] as const) {
  test(`on ${what} they can talk or type without looking for the button`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { path: '/read/alice/202' });
    await expect(slip(page).getByRole('button', { name: read.soFar })).toBeAttached();
    for (const name of [tell.talk, meet.type]) {
      await expect(button(page, name)).toBeInViewport({ ratio: 0.99 });
    }
  });
}

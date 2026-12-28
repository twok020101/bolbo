import { makeEpub } from './made-up-book.ts';
import { BOOKS, expect, type Page, test } from './test.ts';

const LANGS = {
  hi: {
    books: 'किताबें',
    start: 'यहाँ से शुरू कीजिए',
    first: 'काबुलीवाला रवींद्रनाथ टैगोर छोटी, 2 मिनट के भाग',
    whole: 'बड़े भाई साहब मुंशी प्रेमचंद के अपने शब्दों में 27 मिनट',
    longest: 'शरलॉक होम्स के कारनामे आर्थर कॉनन डॉयल 13 घंटे',
    bring: 'अपनी किताब लाइए',
    other: 'English',
  },
  en: {
    books: 'Books',
    start: 'Start here',
    first: 'Kabuliwala Rabindranath Tagore Short, in 2-minute parts',
    whole: 'Bade Bhai Sahab In Munshi Premchand’s own words 27 min',
    longest: 'The Adventures of Sherlock Holmes Arthur Conan Doyle 13 hours',
    bring: 'Bring your own book',
    other: 'हिन्दी',
  },
};

/** The shelf of someone who has chosen a language and nothing else. */
async function openShelf(page: Page, lang: keyof typeof LANGS = 'en') {
  await page.addInitScript((lang) => {
    if (!localStorage.getItem('bolbo-lang')) localStorage.setItem('bolbo-lang', lang);
  }, lang);
  await page.goto('/books');
  await expect(page.getByRole('heading', { name: LANGS[lang].books, exact: true })).toBeFocused();
}

/** The books on the shelf, without the one that lies open above them. */
const tiles = (page: Page) => page.locator('.b-books > li');
const tile = (page: Page, title: string) => tiles(page).filter({ hasText: title });
const bring = (page: Page, file: ReturnType<typeof makeEpub>) =>
  page.getByLabel('Bring your own book').setInputFiles(file);

const PROSE = '<p>The road went on, and nobody came.</p>'.repeat(30);
const mine = () => makeEpub({ 'a.xhtml': `<h1>The Road</h1>${PROSE}` }, { title: 'My Own Book' });

for (const lang of ['hi', 'en'] as const) {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 195, height: 422 }, // a phone at 200%
  ]) {
    test(`a first visit in ${lang} at ${viewport.width} wide`, async ({ page }) => {
      const text = LANGS[lang];
      await page.setViewportSize(viewport);
      await openShelf(page, lang);

      await expect(tiles(page)).toHaveCount(BOOKS - 1);
      await expect(tiles(page).first().getByRole('button')).toHaveAccessibleName(text.first);
      await expect(page.getByRole('button', { name: text.whole })).toBeVisible();
      await expect(tiles(page).last().getByRole('button')).toHaveAccessibleName(text.longest);

      // Everything can be reached, and no word is cut off at a side.
      for (const name of [text.start, text.longest, text.bring, text.other]) {
        const button = page.getByRole('button', { name, exact: true });
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 0.9 });
      }
      const cut = await page
        .locator('.b-shelf :is(.b-scroll, .b-cover, .plate, button)')
        .evaluateAll((all) =>
          all.filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent),
        );
      expect(cut).toEqual([]);

      await page.getByRole('button', { name: text.start }).click();
      await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
    });
  }
}

test('the book they are in lies open above the others, and goes on where they were', async ({ page }) => {
  await openShelf(page);
  await tile(page, 'Alice').getByRole('button').click();
  await expect(page).toHaveURL('/read/alice/101');
  await page.goto('/read/alice/201');
  await expect(page.locator('.b-reader-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Books' }).click();

  await expect(page.getByRole('button', { name: 'Start here' })).toBeHidden();
  await expect(page.locator('.b-now')).toContainText('Alice’s Adventures in Wonderland');
  await expect(page.locator('.b-now')).toContainText('The Pool of Tears');
  await page.getByRole('button', { name: 'Read on' }).click();
  await expect(page).toHaveURL('/read/alice/201');
});

test('the shelf changes to the other language, and stays in it', async ({ page }) => {
  await openShelf(page);
  await page.getByRole('button', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('heading', { name: 'और किताबें' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'और किताबें' })).toBeVisible();
});

test('a book of their own opens, stays when the app is opened again, and can be removed', async ({
  page,
}) => {
  await openShelf(page);
  await bring(page, mine());
  await expect(page).toHaveURL(/\/read\/u_[0-9a-f]{32}\/101$/);
  await expect(page.getByText('The road went on, and nobody came.').first()).toBeVisible();
  const address = page.url();

  await page.getByRole('button', { name: 'Books' }).click();
  await expect(page).toHaveURL('/books');
  await page.reload();
  await expect(page.locator('.b-now')).toContainText('My Own Book');
  await expect(tiles(page)).toHaveCount(BOOKS + 1);
  await tile(page, 'My Own Book').getByRole('button', { name: 'A Writer' }).click();
  await expect(page).toHaveURL(address);
  await page.getByRole('button', { name: 'Books' }).click();

  await tile(page, 'My Own Book').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Remove “My Own Book”?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(tiles(page)).toHaveCount(BOOKS + 1);
  await tile(page, 'My Own Book').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(tiles(page)).toHaveCount(BOOKS - 1);
  await expect(page.getByRole('button', { name: 'Start here' })).toBeVisible();

  await page.goto('/books');
  await expect(tiles(page)).toHaveCount(BOOKS - 1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('u_');
});

test('a file that can’t be read says so, and the next one still opens', async ({ page }) => {
  await openShelf(page);
  await bring(page, { ...mine(), buffer: Buffer.from('%PDF-1.7 not a book') });
  await expect(page.getByRole('alert')).toHaveText('This isn’t an EPUB. Choose another file.');
  await bring(page, makeEpub({ 'a.xhtml': '<img src="page.jpg" alt=""/>' }));
  await expect(page.getByRole('alert')).toHaveText('We found no words to read in it.');
  await expect(tiles(page)).toHaveCount(BOOKS - 1);
  await bring(page, mine());
  await expect(page).toHaveURL(/\/read\/u_/);
});

test('a phone that can’t keep a book says so', async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('The phone is full', 'QuotaExceededError');
    };
  });
  await openShelf(page);
  await bring(page, mine());
  await expect(page.getByRole('alert')).toHaveText('This phone couldn’t keep the book.');
});

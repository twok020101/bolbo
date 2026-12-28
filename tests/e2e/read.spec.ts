import type { TellingView } from '../../shared/api.ts';
import { LANGUAGES } from '../../shared/languages.ts';
import sample from '../../shared/sample-telling.json' with { type: 'json' };
import { words } from '../../web/words.ts';
import { Finger, isSeen, middleOf, turnTo } from './hands.ts';
import { makeEpub } from './made-up-book.ts';
import { BOOKS, expect, type Page, test } from './test.ts';

const { read: say, places, trouble, part } = words.en;

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const slip = (page: Page) => page.locator('.b-paper');
const card = (page: Page) => page.locator('.b-card-word');
const bands = (page: Page, colour: string) =>
  page.locator(`.b-book > .b-leaves > .b-behind [data-colour="${colour}"]`);
const tool = (page: Page, name: string) => page.locator('.b-reader-bar').getByRole('button', { name });

/** Opens a book as someone who has chosen a language and has seen how a page works. */
async function open(page: Page, path: string, lang: 'hi' | 'en' = 'en') {
  await page.addInitScript((lang) => {
    if (!localStorage.getItem('bolbo-lang')) localStorage.setItem('bolbo-lang', lang);
    localStorage.setItem('bolbo-hint', 'seen');
  }, lang);
  await page.goto(`/read/${path}`);
  await expect(page.getByRole('heading').first()).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
}

/** This page of the section is open, and no leaf is turning any more. */
async function onPage(page: Page, n: number) {
  await expect(page.getByRole('img', { name: new RegExp(`^Page ${n} of`) })).toBeVisible();
  await expect(page.locator('.b-flip')).toHaveCount(0);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('pages turn with a swipe, a tap at the side, the keys and the arrows', async ({ page }) => {
      await open(page, 'alice/101');
      const finger = await Finger.on(page);
      await onPage(page, 1);
      await finger.swipe(viewport.width - 40, 40);
      await onPage(page, 2);
      await finger.swipe(40, viewport.width - 40);
      await onPage(page, 1);
      await page.touchscreen.tap(viewport.width - 20, 300);
      await onPage(page, 2);
      await page.touchscreen.tap(20, 300);
      await onPage(page, 1);
      await page.touchscreen.tap(viewport.width / 2, 300);
      await onPage(page, 1);
      await page.keyboard.press('ArrowRight');
      await onPage(page, 2);
    });

    test('a leaf follows the finger, and falls back when it is let go too early', async ({ page }) => {
      await open(page, 'alice/101');
      const finger = await Finger.on(page);
      await onPage(page, 1);
      const leaf = page.locator('.b-flip [data-back]');
      const shine = () => leaf.evaluate((back) => back.getBoundingClientRect().left);
      await finger.down(viewport.width - 30);
      await finger.move(viewport.width - 90);
      await expect(leaf).toBeVisible();
      const first = await shine();
      await finger.move(viewport.width - 130);
      await expect.poll(shine).toBeLessThan(first);
      await expect(page.getByRole('img', { name: /^Page 1 of/ })).toBeVisible();
      // It rests, so it isn't a fast swipe.
      await page.waitForTimeout(120);
      await finger.move(viewport.width - 131);
      await finger.up();
      await onPage(page, 1);
      await expect(page).toHaveURL('/read/alice/101');
    });

    for (const lang of ['hi', 'en'] as const) {
      test(`every page can be reached in ${lang}, whatever the letters`, async ({ page }) => {
        test.slow();
        await open(page, 'bade-bhai-sahab/1', lang);
        const text = words[lang].read;
        for (const size of text.sizes) {
          await tool(page, text.letters).click();
          await button(page, size).click();
          await page.keyboard.press('Escape');
          // Nothing lies behind the last page.
          const [sheet, room] = await page.evaluate(() => {
            const width = document.querySelector('.b-leaves')?.clientWidth ?? 1;
            const sheet = document.querySelector('.b-leaves .b-words')?.scrollWidth ?? 0;
            const room = document.querySelector('.b-behind')?.clientWidth ?? 0;
            return [Math.round(sheet / width), Math.round(room / width)];
          });
          expect(room).toBe(sheet);
        }
        // Without a width, Safari puts all of a chapter on one page. Chrome doesn't mind.
        await expect(page.locator('.b-book > .b-leaves > .b-words')).not.toHaveCSS('column-width', 'auto');
        await turnTo(page, button(page, text.tellIt));
        await expect(button(page, text.tellIt)).toBeInViewport({ ratio: 1 });
        await expect(button(page, text.goOn)).toBeInViewport({ ratio: 1 });
      });
    }

    test('nothing sticks out of its page, even with large text', async ({ page }) => {
      // Twice the zoom is half the width.
      await page.setViewportSize({ width: viewport.width / 2, height: viewport.height / 2 });
      for (const [i, path] of ['bade-bhai-sahab/1', 'bade-bhai-sahab/2', 'alice/101'].entries()) {
        if (i === 0) await open(page, path, 'hi');
        else await page.goto(`/read/${path}`);
        await expect(page.getByRole('heading').first()).toBeVisible();
        const wide = await page.evaluate(() => {
          const width = document.querySelector('.b-leaves')?.clientWidth ?? 1;
          return [...document.querySelectorAll('.b-leaves :is(p, h1, h2)')].filter((block) =>
            [...block.getClientRects()].some((box) => box.width > width - 40),
          ).length;
        });
        expect(wide, path).toBe(0);
        expect(await page.locator('.b-reader').evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
      }
    });
  });
}

test('the end of a section: tell it, or read on', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1');
  await expect(page.locator('.b-foot')).toContainText(say.turnIn(1));
  await turnTo(page, button(page, say.tellIt));
  await expect(page.locator('.b-foot')).toContainText(say.yourTurn);
  await expect(tool(page, say.bookmark)).toBeDisabled();
  await button(page, say.tellIt).click();
  await expect(page).toHaveURL('/tell/bade-bhai-sahab/1');
  await page.goBack();
  await expect.poll(() => isSeen(button(page, say.tellIt))).toBe(true);

  await button(page, say.goOn).click();
  await expect(page).toHaveURL('/read/bade-bhai-sahab/2');
  await expect(
    heading(page, 'Bade Bhai Sahab, Munshi Premchand’s story, retold by us. Part 2, two minutes'),
  ).toBeFocused();
  // Back past the first page is the end of the part before.
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
  await expect.poll(() => isSeen(button(page, say.tellIt))).toBe(true);
});

test('a place is kept, whatever moves the words', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1');
  await turnTo(page, page.getByText('Every subject has its hour.'));
  // The first sentence of a page is what is kept.
  const [block, sentence] = await page.evaluate(() => {
    const first = [...document.querySelectorAll<HTMLElement>('.b-book > .b-leaves [data-s]')].find(
      (sentence) => (sentence.getClientRects()[0]?.left ?? -1) >= 0,
    );
    return [first?.closest<HTMLElement>('[data-b]')?.dataset.b, first?.dataset.s];
  });
  const place = page.locator(`.b-book > .b-leaves [data-b="${block}"] [data-s="${sentence}"]`);
  const here = () => expect.poll(() => isSeen(place)).toBe(true);

  await tool(page, say.letters).click();
  await button(page, 'Largest').click();
  await here();
  await page.setViewportSize({ width: 360, height: 640 });
  await here();

  await tool(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(place).toHaveText(/\p{Script=Devanagari}/u);
  await here();
  await tool(page, say.translate).click();
  await button(page, 'English').click();
  await here();

  await page.reload();
  await here();
  await button(page, places.watch).click();
  await expect(page).toHaveURL('/watch');
  await page.goBack();
  await here();
  await page.goto('/');
  await expect(page).toHaveURL('/read/bade-bhai-sahab/1');
  await here();
  // One press of back is the shelf.
  await page.goBack();
  await expect(page).toHaveURL('/books');
});

test('every page can be reached when the typeface comes after the words', async ({ page }) => {
  let arrive = () => {};
  const late = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.route('**/TiroDevanagariHindi*', async (route) => {
    await late;
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-letters', JSON.stringify({ size: 3, night: false }));
    // Safari never sends this.
    document.fonts.addEventListener('loadingdone', (event) => event.stopImmediatePropagation());
  });
  await page.goto('/read/alice/101');
  const room = () =>
    page
      .locator('.b-book > .b-leaves > .b-behind')
      .evaluate((room) => Math.round(room.clientWidth / innerWidth));
  const pages = () =>
    page
      .locator('.b-book > .b-leaves > .b-words')
      .evaluate((text) => Math.round(text.scrollWidth / innerWidth));
  await expect.poll(async () => (await room()) === (await pages())).toBe(true);
  const before = await pages();
  const place = page.getByText('There was nothing so very remarkable in that');
  await turnTo(page, place);

  arrive();
  await expect.poll(pages).not.toBe(before);
  await expect.poll(async () => (await room()) === (await pages())).toBe(true);
  await expect.poll(() => isSeen(place)).toBe(true);
});

for (const book of ['bade-bhai-sahab/1', 'shatranj-ke-khiladi/101'] as const) {
  test(`on its side, a phone shows the whole end of a section of ${book}`, async ({ page }) => {
    await page.setViewportSize({ width: 734, height: 290 });
    await page.addInitScript(() =>
      localStorage.setItem('bolbo-letters', JSON.stringify({ size: 3, night: false })),
    );
    await open(page, book, 'hi');
    const outside = await page.locator('.b-end').evaluateAll((ends) =>
      ends.flatMap((end) => {
        const leaf = end.getBoundingClientRect();
        return [...end.querySelectorAll('button, a')]
          .filter((one) => {
            const { left, right, top, bottom } = one.getBoundingClientRect();
            return left < leaf.left || right > leaf.right || top < leaf.top || bottom > leaf.bottom;
          })
          .map((one) => one.textContent);
      }),
    );
    expect(outside).toEqual([]);
  });
}

test('with large text, each button at the end of a section is whole on its page', async ({ page }) => {
  await page.setViewportSize({ width: 196, height: 330 });
  await open(page, 'bade-bhai-sahab/1');
  const cut = await page.locator('.b-leaves').evaluate((leaves) => {
    const { left, top, bottom, width } = leaves.getBoundingClientRect();
    const pageOf = (x: number) => Math.floor((x - left + leaves.scrollLeft) / width);
    return [...leaves.querySelectorAll('.b-end button')]
      .filter((one) => {
        const boxes = [...one.getClientRects()];
        const [box] = boxes;
        const isWhole = box && boxes.length === 1 && box.top >= top - 1 && box.bottom <= bottom + 1;
        return !isWhole || pageOf(box.left) !== pageOf(box.right);
      })
      .map((one) => one.textContent);
  });
  expect(cut).toEqual([]);
  await turnTo(page, button(page, say.tellIt));
  await expect(button(page, say.tellIt)).toBeInViewport({ ratio: 1 });
  await turnTo(page, button(page, say.goOn));
  await expect(button(page, say.goOn)).toBeInViewport({ ratio: 1 });
});

test('a page that is turning when the words move still turns', async ({ page }) => {
  await open(page, 'alice/101');
  await onPage(page, 1);
  // As when the typeface comes late.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.b-leaves')?.focus();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const words = document.querySelector<HTMLElement>('.b-words');
    if (words) words.style.letterSpacing = '0.4px';
  });
  await onPage(page, 2);
});

test('words are highlighted, found again and set free', async ({ page }) => {
  await open(page, 'alice/101');
  const finger = await Finger.on(page);
  const first = page.getByText('Alice was beginning to get very tired');
  const second = page.getByText('So she was considering in her own mind');
  await finger.hold(first, second);
  await expect(bands(page, 'taken')).not.toHaveCount(0);
  await button(page, `${say.highlight}: ${say.colours.guava}`).click();
  await expect(card(page)).toBeHidden();
  await expect(bands(page, 'taken')).toHaveCount(0);
  const lines = await bands(page, 'guava').count();
  expect(lines).toBeGreaterThan(5);
  await onPage(page, 1);

  await page.reload();
  await expect(bands(page, 'guava')).toHaveCount(lines);
  await tool(page, say.contents).click();
  await slip(page).getByRole('button', { name: 'Advice from a Caterpillar' }).first().click();
  await expect(page).toHaveURL('/read/alice/501');
  await expect(heading(page, 'Advice from a Caterpillar')).toBeFocused();

  await tool(page, say.contents).click();
  await slip(page)
    .getByRole('button', { name: `${say.marks} (1)` })
    .click();
  await slip(page).getByRole('button', { name: 'Alice was beginning' }).click();
  await expect(page).toHaveURL('/read/alice/101');
  await expect(first).toBeInViewport();

  // While they tell it, it is there to help them remember.
  await page.goto('/tell/alice/101');
  await expect(page.getByRole('listitem').filter({ hasText: 'Alice was beginning' })).toBeVisible();

  await page.goto('/read/alice/101');
  await first.tap({ position: { x: 60, y: 8 } });
  await expect(button(page, `${say.highlight}: ${say.colours.guava}`)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await button(page, say.unmark).click();
  await expect(bands(page, 'guava')).toHaveCount(0);
});

test('the card stays beside its word when the phone is turned, and with large text', async ({ page }) => {
  const look = () =>
    page.evaluate(() => {
      const boxOf = (one?: Element | null) => one?.getBoundingClientRect() ?? new DOMRect();
      const [it, word, paper] = ['.b-card-word', '.b-book > .b-leaves [data-colour="taken"]', '.b-book'].map(
        (name) => boxOf(document.querySelector(name)),
      ) as [DOMRect, DOMRect, DOMRect];
      const covers =
        it.left < word.right && it.right > word.left && it.top < word.bottom && it.bottom > word.top;
      const isInside =
        it.left >= paper.left &&
        it.right <= paper.right &&
        it.top >= paper.top - 1 &&
        it.bottom <= paper.bottom + 1;
      return { covers, isInside };
    });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'alice/101');
  await page.getByText('Alice was beginning to get very tired').tap({ position: { x: 120, y: 8 } });
  await expect(card(page).locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
  await expect.poll(look).toEqual({ covers: false, isInside: true });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(look).toEqual({ covers: false, isInside: true });

  // Twice the zoom is half the width.
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 195, height: 422 });
  // The words are laid out in the next frame. What is chosen before that can end up on another page.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press('ArrowRight');
  // The next page is all in the middle of one long sentence, and that one is taken.
  await page.keyboard.press('ArrowDown');
  await expect(card(page)).toBeVisible();
  const wide = await card(page).evaluate((card) => {
    const { right } = card.getBoundingClientRect();
    return [...card.querySelectorAll('button')].filter((each) => each.getBoundingClientRect().right > right)
      .length;
  });
  expect(wide).toBe(0);
});

test('a sentence that was marked before highlights had colours is still marked', async ({ page }) => {
  await page.addInitScript(() => {
    const mark = { chapter: 1, at: [1, 0], lang: 'en', t: 'So she was considering' };
    localStorage.setItem('bolbo-book-alice', JSON.stringify({ marks: [mark], folds: [] }));
  });
  await open(page, 'alice/101');
  await expect(bands(page, 'haldi')).not.toHaveCount(0);
});

test('a ribbon goes with its page, and none hangs on the page under it', async ({ page }) => {
  await open(page, 'alice/101');
  await tool(page, say.bookmark).click();
  const ribbon = page.locator('.b-book > .b-ribbon');
  await expect(ribbon).toBeVisible();
  // It drops in once, and from then on it only hangs there.
  await expect(ribbon).toHaveAttribute('data-new', 'false');
  const finger = await Finger.on(page);
  await finger.down(360);
  await finger.move(300);
  await finger.move(200);
  await expect(page.locator('.b-flip .b-ribbon')).not.toHaveCount(0);
  await expect(ribbon).toBeHidden();
  await page.waitForTimeout(120);
  await finger.move(330);
  await finger.up();
  await onPage(page, 1);
  await expect(ribbon).toBeVisible();
  await expect(ribbon).toHaveAttribute('data-new', 'false');

  // Back from the next page, it comes with the leaf.
  await page.keyboard.press('ArrowRight');
  await onPage(page, 2);
  await expect(page.locator('.b-flip')).toHaveCount(0);
  await finger.down(20);
  await finger.move(90);
  await finger.move(200);
  await expect(page.locator('.b-flip .b-ribbon')).not.toHaveCount(0);
  await finger.move(330);
  await finger.up();
  await onPage(page, 1);
  await expect(ribbon).toHaveAttribute('data-new', 'false');
});

test('a page gets a bookmark, and is found again', async ({ page }) => {
  await open(page, 'alice/101');
  await page.keyboard.press('ArrowRight');
  await onPage(page, 2);
  await tool(page, say.bookmark).click();
  await expect(page.locator('.b-ribbon')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await onPage(page, 3);
  await expect(page.locator('.b-ribbon')).toBeHidden();

  await tool(page, say.contents).click();
  await slip(page)
    .getByRole('button', { name: `${say.marks} (1)` })
    .click();
  await slip(page).getByRole('button', { name: say.bookmark }).click();
  await onPage(page, 2);
  await tool(page, say.bookmark).click();
  await expect(page.locator('.b-ribbon')).toBeHidden();
});

test('a tap on a word says what it means, and its sentence can be read in another language', async ({
  page,
}) => {
  await open(page, 'alice/101');
  const word = page.getByText('Alice was beginning to get very tired');
  await word.tap({ position: { x: 120, y: 8 } });
  await expect(card(page).getByRole('strong')).toHaveText('beginning');
  await expect(card(page).locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
  await expect(card(page).locator('.waits')).toHaveCount(0);
  await button(page, say.translateIt).click();
  await expect(card(page).locator('.answer')).toHaveText(/\p{Script=Devanagari}/u);
  await expect(card(page)).toContainText(say.translated);
  // A tap on the page only takes the card away.
  await page.touchscreen.tap(380, 200);
  await expect(card(page)).toBeHidden();
  await onPage(page, 1);

  // The answer is paid for once.
  await page.route('**/sections/*/word', (route) => route.abort());
  await word.tap({ position: { x: 120, y: 8 } });
  await expect(card(page).locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
});

test('a word is explained in one more language, for every word from then on', async ({ page }) => {
  await open(page, 'alice/101');
  const line = page.getByText('Alice was beginning to get very tired');
  await line.tap({ position: { x: 120, y: 8 } });
  await expect(card(page).locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
  const also = card(page).getByRole('combobox', { name: say.also });
  await expect(also.getByRole('option')).toHaveCount(Object.keys(LANGUAGES).length);
  await also.selectOption({ label: 'தமிழ்' });
  const inTamil = card(page).locator('p[lang="ta"]');
  await expect(inTamil).toHaveText(/^[\p{Script=Tamil} ]+$/u);
  await expect(card(page).locator('p[lang="en"]')).toBeVisible();

  await page.reload();
  await line.tap({ position: { x: 20, y: 8 } });
  await expect(card(page).getByRole('strong')).toHaveText('Alice');
  await expect(inTamil).toHaveText(/^[\p{Script=Tamil} ]+$/u);
  await also.selectOption('');
  await expect(inTamil).toBeHidden();
});

test('everything on the card of a word is in sight in the middle of a phone, or an arrow shows there is more', async ({
  page,
}) => {
  await page.route('**/word', (route) =>
    route.fulfill({
      json: {
        meaning:
          { ta: 'ஒரு முறை விரைவாக உள்ளே எட்டிப் பார்த்தாள்' }[route.request().postDataJSON().lang as 'ta'] ??
          'a very quick look at something',
      },
    }),
  );
  await page.addInitScript(() => localStorage.setItem('bolbo-also', 'ta'));
  // An iPhone 16 with the bars of Safari.
  await page.setViewportSize({ width: 393, height: 659 });
  await open(page, 'alice/101');
  const line = page.getByText('Alice was beginning to get very tired');
  await line.tap({ position: { x: 120, y: 100 } });
  await expect(card(page).locator('p[lang="ta"]')).toBeInViewport({ ratio: 1 });
  await expect(button(page, say.whole)).toBeInViewport({ ratio: 1 });
  await expect(card(page).locator('.more')).toBeHidden();

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 734, height: 290 });
  await expect.poll(async () => (await middleOf(line, 'bank'))[0]).toBeLessThan(734);
  await page.touchscreen.tap(...(await middleOf(line, 'bank')));
  await expect(card(page).locator('p[lang="ta"]')).toBeInViewport({ ratio: 1 });
  await expect(card(page).locator('.more')).toBeVisible();
  await button(page, say.whole).scrollIntoViewIfNeeded();
  await expect(card(page).locator('.more')).toBeHidden();
});

test('the first page that someone opens says how it works, once', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'en'));
  await page.goto('/read/alice/101');
  await expect(slip(page)).toContainText('Tap a word');
  await (await Finger.on(page)).swipe(370, 40, 200);
  await onPage(page, 2);
  await expect(slip(page)).toBeHidden();
  await page.reload();
  await onPage(page, 2);
  await expect(slip(page)).toBeHidden();
});

test('a whole book in another language, and one sentence of it in the original', async ({ page }) => {
  await open(page, 'alice/101');
  await tool(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'hi');
  await expect(page.getByText(say.translated)).toBeVisible();
  await expect(page.getByText('Alice was beginning to get very tired')).toBeHidden();

  await (await Finger.on(page)).hold(page.locator('[data-b="0"] [data-s="0"]'));
  await expect(card(page).locator('.meaning p')).toHaveText(/^[a-z ]+$/i);
  await button(page, say.original).click();
  await expect(card(page).locator('.answer')).toHaveText(/^Alice was beginning to get very tired/);
});

test('a book can be read in every language', async ({ page }) => {
  await open(page, 'alice/101');
  await tool(page, say.translate).click();
  await expect(slip(page).getByRole('button')).toHaveCount(Object.keys(LANGUAGES).length);
  // On its side, a phone still shows all of them, also where the letters are wide and take three rows.
  const upright = page.viewportSize() ?? { width: 390, height: 844 };
  await page.setViewportSize({ width: 734, height: 290 });
  await expect(slip(page).getByRole('button').last()).toBeInViewport({ ratio: 0.6 });
  await page.setViewportSize(upright);
  await button(page, 'ଓଡ଼ିଆ').click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'od');
  await expect(page.locator('[data-b="0"] [data-s="0"]')).toHaveText(/^\P{L}*\p{Script=Oriya}/u);
});

test('a translation that fails can be tried again', async ({ page }) => {
  await open(page, 'alice/101');
  await page.route('**/sections/*/hi', (route) => route.abort());
  await tool(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(page.locator('.b-foot')).toContainText(trouble.offline[0]);
  await expect(page.getByText('Alice was beginning to get very tired')).toBeVisible();
  await page.unrouteAll();
  await button(page, trouble.again).click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'hi');
});

test('a translation only stands in its own chapter', async ({ page }) => {
  await open(page, 'alice/301');
  await tool(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'hi');
  await page.route('**/api/books/**', () => {}); // no answer
  // As a video of the first chapter does.
  await page.evaluate(() => {
    history.pushState(null, '', '/read/alice/101');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText('Alice was beginning to get very tired')).toBeVisible();
  await expect(page.locator('.b-words')).toHaveAttribute('lang', 'en');
});

test('without money for translations the page says so, and asks nobody to try again', async ({ page }) => {
  await open(page, 'alice/101');
  await page.route('**/sections/*/hi', (route) => route.fulfill({ status: 429, json: { error: 'full' } }));
  await tool(page, say.translate).click();
  await button(page, 'हिन्दी').click();
  await expect(page.locator('.b-foot')).toContainText(trouble.full[0]);
  await expect(button(page, trouble.again)).toBeHidden();
});

test('a word at the side of a page can be tapped too', async ({ page }) => {
  await open(page, 'alice/101');
  const line = page.getByText('Alice was beginning to get very tired');
  await line.tap({ position: { x: 30, y: 8 } });
  await expect(card(page).getByRole('strong')).toHaveText('Alice');
  await page.keyboard.press('Escape');
  // Nothing comes before the first page, so its left edge has nothing to turn.
  await line.tap({ position: { x: 4, y: 8 } });
  await expect(card(page).getByRole('strong')).toHaveText('Alice');
});

test('only the word they tapped last is answered', async ({ page }) => {
  await open(page, 'alice/101');
  const { promise: wait, resolve: answer } = Promise.withResolvers<void>();
  await page.route('**/sections/*/word', async (route) => {
    if (route.request().postDataJSON().word !== 'beginning') return route.continue();
    await wait;
    await route.fulfill({ json: { meaning: 'too late' } });
  });
  const sentence = page.getByText('Alice was beginning to get very tired');
  const asked = page.waitForRequest('**/sections/*/word');
  await sentence.tap({ position: { x: 120, y: 8 } });
  await asked;
  await page.keyboard.press('Escape');
  await sentence.tap({ position: { x: 190, y: 8 } });
  await expect(card(page).locator('.meaning p:not(.waits)')).toBeVisible();
  const late = page.waitForResponse('**/sections/*/word');
  answer();
  await late;
  await expect(card(page)).not.toContainText('too late');
});

test('a book that is open in two tabs keeps the marks of both', async ({ page, context }) => {
  const other = await context.newPage();
  for (const each of [page, other]) await open(each, 'alice/101');
  await page.bringToFront();
  await (await Finger.on(page)).hold(page.getByText('Alice was beginning to get very tired'));
  await button(page, `${say.highlight}: ${say.colours.haldi}`).click();
  await other.bringToFront();
  await other.keyboard.press('ArrowRight');
  await onPage(other, 2);
  await (await Finger.on(other)).hold(other.locator('[data-b="2"] [data-s="0"]'));
  await button(other, `${say.highlight}: ${say.colours.haldi}`).click();
  await page.reload();
  await tool(page, say.contents).click();
  await expect(button(page, `${say.marks} (2)`)).toBeVisible();
});

test('a book that was removed in another tab is not opened again', async ({ page, context }) => {
  const note = '<p id="n"><a href="#top">1</a> A small town.</p>';
  const text = `<h1>The Road</h1><blockquote><p>We left Ujjain<a href="#n">1</a> at dawn.</p></blockquote>`;
  const prose = '<p>The road went on, and nobody came.</p>'.repeat(60);
  await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'en'));
  await page.goto('/books');
  await page
    .getByLabel(words.en.shelf.bring)
    .setInputFiles(makeEpub({ 'a.xhtml': text + prose + note }, { title: 'My Own Book' }));
  await expect(page.getByText('We left Ujjain at dawn.')).toBeVisible();
  await expect(page.getByText('1 A small town.')).toBeVisible();

  const other = await context.newPage();
  await other.goto('/books');
  await other.getByRole('button', { name: 'Remove' }).click();
  await other.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(other.locator('.b-books > li')).toHaveCount(BOOKS - 1);
  await page.bringToFront();
  await page.keyboard.press('ArrowRight');
  await onPage(page, 2);
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText(say.noPage);
  await page.goto('/');
  await expect(page).toHaveURL('/books');
});

test('what we retold has its other language at once, and its own meanings', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1', 'hi');
  await page.route('/api/books/**', (route) => route.abort());
  const { translateIt, tellIt } = words.hi.read;
  const word = page.getByRole('button', { name: 'हाशियों' });
  const meaning = card(page).getByText('पन्ने के किनारे');
  await word.click();
  await expect(meaning).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(meaning).toBeHidden();
  await word.press('Enter');
  await expect(meaning).toBeInViewport({ ratio: 1 });
  await page.touchscreen.tap(20, 200);
  await expect(meaning).toBeHidden();
  await expect(button(page, tellIt)).not.toBeInViewport();

  await (await Finger.on(page)).hold(page.getByText('भाई साहब मुझसे पाँच साल बड़े हैं'));
  await button(page, translateIt).click();
  await expect(card(page).locator('.answer')).toHaveText(/^My brother is five years older than me/);
});

test('any other word of what we retold can be asked about too', async ({ page }) => {
  await open(page, 'bade-bhai-sahab/1', 'hi');
  await (await Finger.on(page)).hold(page.getByText('भाई साहब मुझसे पाँच साल बड़े हैं'));
  await expect(card(page).locator('.meaning p')).toHaveText(/^[\p{Script=Devanagari} ]+$/u);
  await expect(card(page).locator('.waits')).toHaveCount(0);
});

test('at night only the book is dark', async ({ page }) => {
  await open(page, 'alice/101');
  await tool(page, say.letters).click();
  await button(page, say.night).click();
  await expect(page.locator('.b-book')).toHaveCSS('background-color', 'rgb(26, 31, 92)');
  await button(page, places.books).click();
  await expect(heading(page, places.books)).toBeVisible();
  await expect(page.locator('.b-app')).toHaveCSS('background-color', 'rgb(205, 231, 248)');
});

test('the address follows the pages, and stays behind when the book is closed', async ({ page }) => {
  await open(page, 'alice/101');
  await turnTo(page, button(page, say.goOn));
  await button(page, say.goOn).first().click();
  await expect(page).toHaveURL('/read/alice/102');
  await button(page, places.books).click();
  await expect(page).toHaveURL('/books');
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page).toHaveURL('/books');
});

test('a section can be told without reading to its end', async ({ page }) => {
  await open(page, 'shatranj-ke-khiladi/101');
  await tool(page, say.contents).click();
  await slip(page).getByRole('button', { name: say.tellNow }).nth(1).click();
  await expect(page).toHaveURL('/tell/shatranj-ke-khiladi/102');
});

test('whoever brought them here can be heard telling this part', async ({ page }) => {
  const view: TellingView = {
    telling: { ...sample, v: 1, story: 'bade-bhai-sahab', part: 1 } as TellingView['telling'],
    teller: { id: 'p1', name: 'Asha' },
    mine: false,
    followed: false,
    hearted: false,
    readable: true,
    likeness: false,
    asked: false,
    next: 't2',
    audience: 'everyone',
    review: 'passed',
  };
  await page.route('/api/tellings/t1', (route) => route.fulfill({ json: view }));
  await open(page, 'bade-bhai-sahab/2?from=t1');
  const hear = button(page, say.hear('Asha', part(2)));
  await turnTo(page, hear);
  await hear.click();
  await expect(page).toHaveURL('/t/t2');

  // Their Part 2 is not offered under another part.
  await page.goto('/read/bade-bhai-sahab/3?from=t1');
  await expect(page.getByRole('link', { name: 'The whole story' })).toBeAttached();
  await expect(page.getByRole('button', { name: /^Hear/ })).toHaveCount(0);
});

test('a book in another language offers theirs once, on whatever comes first', async ({ page }) => {
  const { inOwnLang, alsoInOwn, asItIs, hint } = words.hi.read;
  const inHindi = page.waitForResponse('**/api/books/alice/sections/101/hi');
  await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'hi'));
  await page.goto('/read/alice/101');
  await expect(slip(page)).toContainText(hint.title);
  await button(page, inOwnLang).click();
  await inHindi;
  await expect(slip(page)).toHaveCount(0);
  await page.goto('/read/time-machine/101');
  await expect(slip(page)).toContainText(alsoInOwn);
  await button(page, asItIs).click();
  await page.goto('/read/time-machine/201');
  await expect(page.locator('.b-foot')).toBeVisible();
  await expect(slip(page)).toHaveCount(0);
  await page.goto('/read/nasha/101');
  await expect(page.locator('.b-foot')).toBeVisible();
  await expect(slip(page)).toHaveCount(0);
});

test('a page that is not there leads back into the book', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'en'));
  await page.goto('/read/bade-bhai-sahab/9');
  await expect(page.getByRole('alert')).toContainText(say.noPage);
  await button(page, say.startOver).click();
  await expect(heading(page, 'Bade Bhai Sahab')).toBeVisible();
  await page.goto('/read/no-such-book/1');
  await button(page, places.books).last().click();
  await expect(page).toHaveURL('/books');
});

test('closing the telling leads to its page, and so does a section that can’t be told yet', async ({
  page,
}) => {
  await open(page, 'bade-bhai-sahab/1');
  await page.goto('/tell/bade-bhai-sahab/2');
  await button(page, words.en.close).click();
  await expect(page).toHaveURL('/read/bade-bhai-sahab/2');
  // Every section on the shelf can be told, so this one stands in for a book that is not ready.
  await page.route(/kabuliwala\/book\.json/, async (route) => {
    const book = await route.fetch();
    await route.fulfill({
      response: book,
      body: (await book.text()).replace(/(tellable\W+)true/g, '$1false'),
    });
  });
  await page.goto('/tell/kabuliwala/1');
  await expect(page).toHaveURL('/read/kabuliwala/1');
});

test('without a connection, the page says so and waits', async ({ page, context }) => {
  await open(page, 'bade-bhai-sahab/1');
  await page.route(/part-2/, (route) => route.abort());
  await page.goto('/read/bade-bhai-sahab/2');
  await expect(page.getByRole('alert')).toContainText(trouble.offline[0]);
  await context.unrouteAll();
  await page.unrouteAll();
  await button(page, trouble.again).click();
  await expect(page.getByRole('heading', { name: /^Bade Bhai Sahab, Munshi Premchand/ })).toBeVisible();
});

test.describe('someone who comes from a video', () => {
  const arrived = (page: Page) => slip(page).filter({ hasText: say.arrived });

  test('can begin at the beginning', async ({ page }) => {
    await open(page, 'alice/102?from=t1');
    await expect(arrived(page)).toContainText('jumped into its hole');
    await button(page, say.startOver).click();
    await expect(arrived(page)).toHaveCount(0);
    await expect(page).toHaveURL('/read/alice/101');
    await onPage(page, 1);
  });

  test('sees the way out on a short screen, before what happened so far', async ({ page }) => {
    await page.setViewportSize({ width: 734, height: 290 });
    await open(page, 'alice/102?from=t1');
    await expect(arrived(page)).toContainText('jumped into its hole');
    await expect(button(page, say.startOver)).toBeInViewport({ ratio: 1 });
  });

  test('gets back to their own page, in another chapter too', async ({ page }) => {
    await open(page, 'alice/201');
    await page.keyboard.press('ArrowRight');
    await onPage(page, 2);
    const { at } = await page.evaluate(() => JSON.parse(localStorage.getItem('bolbo-book-alice') ?? '{}'));
    await page.goto('/read/alice/102?from=t1');
    await button(page, say.yourPage).click();
    await expect(page).toHaveURL('/read/alice/201');
    await onPage(page, 2);
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('bolbo-book-alice') ?? '{}')),
    ).toMatchObject({ n: 201, at });
  });

  test('keeps their own page while they only look at this part', async ({ page }) => {
    const place = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('bolbo-book-alice') ?? '{}').n as number);
    await open(page, 'alice/201');
    await page.goto('/read/alice/102?from=t1');
    await expect(arrived(page)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await onPage(page, 2);
    await expect(arrived(page)).toHaveCount(0);
    expect(await place()).toBe(201);
    // Past its end they are reading here.
    await turnTo(page, button(page, say.tellIt).nth(1)); // the first one is at the end of the part before
    expect(await place()).toBe(201);
    await page.keyboard.press('ArrowRight');
    await expect.poll(place).not.toBe(201);
    expect(page.url()).not.toContain('from');
  });

  test('just reads on, and is not asked again', async ({ page }) => {
    await open(page, 'alice/102?from=t1');
    await expect(arrived(page)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await onPage(page, 2);
    await expect(arrived(page)).toHaveCount(0);
    await page.reload();
    await onPage(page, 2);
    await expect(arrived(page)).toHaveCount(0);
  });

  test('turns the page with the same tap that takes the slip away, and sees no other one after it', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'en'));
    await page.goto('/read/alice/102?from=t1');
    await expect(arrived(page)).toBeVisible();
    await page.touchscreen.tap((page.viewportSize()?.width ?? 0) - 12, 200);
    await onPage(page, 2);
    await expect(slip(page)).toHaveCount(0);
  });

  test('finds the tale that the video told, not the next one', async ({ page }) => {
    await open(page, 'indian-fairy-tales/301');
    await page.goto('/read/indian-fairy-tales/201?from=t1');
    await expect(slip(page)).toContainText(say.toldThis);
    await expect(heading(page, 'The Lambikin')).toBeVisible();
    await button(page, say.yourPage).click();
    await expect(page).toHaveURL('/read/indian-fairy-tales/301');
  });

  test('is not asked at the first page of a book', async ({ page }) => {
    await open(page, 'alice/101?from=t1');
    await expect(slip(page)).toHaveCount(0);
  });
});

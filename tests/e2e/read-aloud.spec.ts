import type { WebSocketRoute } from '@playwright/test';
import { type HeardSoFar, LINE_REFUSED } from '../../shared/api.ts';
import { words } from '../../web/words.ts';
import { expect, type Page, test } from './test.ts';

/** Someone reads a page aloud: the words light up as they say them. */

const { read, tell, trouble } = words.en;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const next = (page: Page) => page.locator('.b-book > .b-leaves > .b-spoken [data-colour="saying"]');
const onPage = (page: Page, n: number) =>
  expect(page.getByRole('img', { name: new RegExp(`^Page ${n} of`) })).toBeVisible();

async function open(page: Page, path = 'alice/101', isAgreed = true) {
  await page.addInitScript((isAgreed) => {
    localStorage.setItem('bolbo-lang', 'en');
    localStorage.setItem('bolbo-hint', 'seen');
    if (isAgreed) localStorage.setItem('bolbo-read-consent', '1');
  }, isAgreed);
  await page.goto(`/read/${path}`);
  await expect(page.getByRole('heading').first()).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
}

/** The word that is lit, as it stands on the page. */
const litWord = (page: Page) =>
  next(page).evaluate((strip) => {
    const { left, right, top, bottom } = strip.getBoundingClientRect();
    const range = document.createRange();
    const lit: string[] = [];
    for (const sentence of document.querySelectorAll('.b-book > .b-leaves > .b-words [data-s]')) {
      const texts = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const text = texts.currentNode as Text;
        for (const { 0: word, index } of text.data.matchAll(/\S+/g)) {
          range.setStart(text, index);
          range.setEnd(text, index + word.length);
          const box = range.getBoundingClientRect();
          const middle = [(box.left + box.right) / 2, (box.top + box.bottom) / 2] as const;
          if (middle[0] > left && middle[0] < right && middle[1] > top && middle[1] < bottom) lit.push(word);
        }
      }
    }
    return lit.join(' ');
  });

/** Stands in for our server: `hears` says what somebody has read since they last rested. */
async function earsIn(page: Page) {
  let line: WebSocketRoute | undefined;
  let sounds = 0;
  await page.routeWebSocket('**/follow/*', (socket) => {
    line = socket;
    socket.onMessage(() => {
      sounds++;
    });
    socket.send(JSON.stringify({ text: '', isLast: false } satisfies HeardSoFar));
  });
  return {
    hears: (text: string, isLast = false) => line?.send(JSON.stringify({ text, isLast })),
    refuse: (reason: string) => line?.close({ code: LINE_REFUSED, reason }),
    /** The microphone is open, and the line too. */
    areOpen: () => expect.poll(() => sounds).toBeGreaterThan(1),
  };
}

test('they read aloud, and each word lights up in its turn', async ({ page }) => {
  await open(page, 'alice/101', false);
  await button(page, read.readAloud).click();
  await expect(page.getByText(read.agree)).toBeVisible();
  await button(page, tell.agree.yes).click();
  await expect(page.locator('.b-foot')).toContainText(read.fromLit);
  // The whole way: the microphone, our server, and somebody who hears two words at each beep.
  await expect.poll(() => litWord(page), { timeout: 15_000 }).toMatch(/^(get|tired|sitting|her|on)$/);
  await expect(page.locator('.b-foot')).not.toContainText(read.fromLit);
  await button(page, tell.done).click();
  await expect(next(page)).toHaveCount(0);
  await expect(button(page, read.readAloud)).toBeVisible();
});

test('the light follows whoever reads, wherever they go on', async ({ page }) => {
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await expect.poll(() => litWord(page)).toBe('Alice');
  await ears.areOpen();
  ears.hears('Alice was beginn');
  await expect.poll(() => litWord(page)).toBe('to');
  ears.hears('Alice was beginning to get very tired', true);
  await expect.poll(() => litWord(page)).toBe('of');
  // They talk to someone else.
  ears.hears('Mummy can I have some water please', true);
  await page.waitForTimeout(200);
  expect(await litWord(page)).toBe('of');
  // They leave out half a line.
  ears.hears('having nothing to do once or', true);
  await expect.poll(() => litWord(page)).toBe('twice');
  // They stop, and go on from the same word.
  await button(page, tell.done).click();
  await expect(next(page)).toHaveCount(0);
  await button(page, read.readAloud).click();
  await expect.poll(() => litWord(page)).toBe('twice');
});

test('the page turns when they have read it, and where the section ends it is their turn to tell', async ({
  page,
}) => {
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await ears.areOpen();
  const paragraphs = await page
    .locator('.b-book > .b-leaves > .b-words [data-b]')
    .evaluateAll((all) => all.map((one) => one.textContent ?? ''));
  for (const paragraph of paragraphs) {
    const said = paragraph.split(/\s+/);
    for (let i = 0; i < said.length; i += 8) ears.hears(said.slice(i, i + 8).join(' '), true);
    if (paragraph.includes('close by her')) await onPage(page, 2);
  }
  await expect(button(page, read.tellIt).first()).toBeInViewport({ ratio: 1 });
  await expect(next(page)).toHaveCount(0);
});

test('someone who turns to another page reads on from there', async ({ page }) => {
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await ears.areOpen();
  ears.hears('Alice was');
  await expect.poll(() => litWord(page)).toBe('beginning');
  await page.keyboard.press('ArrowRight');
  await onPage(page, 2);
  await expect(next(page)).toBeInViewport();
  await onPage(page, 2);
});

test('the narrator says a word for someone who is stuck on it, once', async ({ page }) => {
  const asked: object[] = [];
  await page.route('**/sections/*/aloud', (route) => {
    asked.push(route.request().postDataJSON());
    return route.continue();
  });
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await ears.areOpen();
  // Nobody is hurried before the first word.
  await page.waitForTimeout(6000);
  expect(asked).toEqual([]);
  ears.hears('Alice was', true);
  await expect.poll(() => asked.length, { timeout: 9000 }).toBe(1);
  expect(asked).toEqual([{ block: 0, sentence: 0, letter: 10, lang: 'en', isWord: true }]);
  await page.waitForTimeout(6500);
  expect(asked).toHaveLength(1);
  expect(await litWord(page)).toBe('beginning');
});

test('only one of them talks at a time, and a word can be looked up in between', async ({ page }) => {
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await ears.areOpen();
  await button(page, read.listen).click();
  await expect(button(page, read.pause)).toBeVisible();
  await expect(button(page, read.readAloud)).toBeVisible();
  await button(page, read.readAloud).click();
  await expect(button(page, read.listen)).toBeVisible();
  await expect(button(page, tell.done)).toBeVisible();
  await page
    .locator('[data-b="0"] [data-s="0"]')
    .first()
    .tap({ position: { x: 60, y: 8 } });
  await expect(page.locator('.b-card-word')).toBeVisible();
  await expect(button(page, read.readAloud)).toBeVisible();
});

test('it says what went wrong, and tries again', async ({ page }) => {
  const ears = await earsIn(page);
  await open(page);
  await button(page, read.readAloud).click();
  await ears.areOpen();
  ears.refuse('failed');
  await expect(page.locator('.b-foot')).toContainText(trouble.failed[0]);
  await expect(next(page)).toHaveCount(0);
  await button(page, trouble.again).click();
  await expect(next(page)).toHaveCount(1);

  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('', 'NotFoundError');
    };
  });
  await button(page, tell.done).click();
  await button(page, read.readAloud).click();
  await expect(page.locator('.b-foot')).toContainText(tell.noMic.missing);
});

for (const lang of ['en', 'hi'] as const) {
  test(`the three buttons below the page never lie on each other, in ${lang}`, async ({ page }) => {
    await earsIn(page);
    await open(page, 'alice/202');
    if (lang === 'hi') {
      await page.addInitScript(() => localStorage.setItem('bolbo-lang', 'hi'));
      await page.reload();
    }
    const { read } = words[lang];
    const size = page.viewportSize() ?? { width: 412, height: 839 };
    /** Neighbours whose names touch, and what sticks out. */
    const crowded = () =>
      page.locator('.b-foot').evaluate((foot) => {
        const line = foot.getBoundingClientRect();
        const names = [...foot.querySelectorAll('button, .page')]
          .filter((one) => one.checkVisibility({ visibilityProperty: true }))
          .map((one) => {
            const inside = document.createRange();
            inside.selectNodeContents(one);
            const { left, right, width } = inside.getBoundingClientRect();
            return { left, right, width, name: one.textContent };
          })
          .filter(({ width }) => width)
          .sort((a, b) => a.left - b.left);
        return names
          .filter(({ left, right }, i) => left < (names[i - 1]?.right ?? line.left) || right > line.right)
          .map(({ name }) => name);
      });
    const everywhere = async (when: string) => {
      // Up to 200% on a small phone.
      for (const width of [160, 197, 240, 262, 300, 326, 361, 375, 393, 430]) {
        await page.setViewportSize({ width, height: 640 });
        await expect.poll(crowded, `${when}, ${width} wide`).toEqual([]);
      }
      await page.setViewportSize(size);
    };
    await everywhere('at rest');
    await button(page, read.readAloud).click();
    await expect(next(page)).toHaveCount(1);
    await everywhere('while they read');
    await button(page, read.listen).click();
    await expect(page.locator('.pace')).toBeVisible();
    await everywhere('while a voice reads');
  });
}

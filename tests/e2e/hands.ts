import { type CDPSession, expect, type Locator, type Page } from '@playwright/test';

/** What someone's hands do with an open book. */

/** Turns pages until this can be seen. */
export async function turnTo(page: Page, what: Locator) {
  await expect(async () => {
    if (await isSeen(what)) return;
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500);
    expect(await isSeen(what)).toBe(true);
  }).toPass({ timeout: 40_000, intervals: [0] });
}

export const isSeen = (what: Locator) =>
  what.first().evaluate((element) => {
    const { left } = element.getClientRects()[0] ?? { left: -1 };
    const page = document.querySelector('.b-leaves')?.getBoundingClientRect();
    return page !== undefined && left >= page.left && left < page.right;
  });

/** One finger, as the browser itself feels it. */
export class Finger {
  private constructor(private readonly session: CDPSession) {}
  static on = async (page: Page) => new Finger(await page.context().newCDPSession(page));

  private touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    this.session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });

  down = (x: number, y = 400) => this.touch('touchStart', x, y);
  move = (x: number, y = 400) => this.touch('touchMove', x, y);
  up = () => this.touch('touchEnd');

  /** Rests on something, moves on to something else if there is that, and lets go. */
  async hold(from: Locator, to?: Locator) {
    const at = async (what: Locator): Promise<[number, number]> => {
      const { x, y, height } = await what.evaluate((element) => {
        const box = element.getClientRects()[0] ?? new DOMRect();
        return { x: box.x, y: box.y, height: box.height };
      });
      return [x + 12, y + height / 2];
    };
    await this.touch('touchStart', ...(await at(from)));
    await new Promise((resolve) => setTimeout(resolve, 550));
    if (to) await this.touch('touchMove', ...(await at(to)));
    await this.touch('touchEnd');
  }

  async swipe(from: number, to: number, y = 400) {
    await this.touch('touchStart', from, y);
    for (let i = 1; i <= 8; i++) await this.touch('touchMove', from + ((to - from) * i) / 8, y);
    await this.touch('touchEnd');
  }
}

/** The middle of a word on the page. */
export const middleOf = (sentence: Locator, word: string) =>
  sentence.evaluate((element, word): [number, number] => {
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      const at = text.data.indexOf(word);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(text, at);
      range.setEnd(text, at + word.length);
      const { x, y, width, height } = range.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    }
    throw new Error(`no ${word} here`);
  }, word);

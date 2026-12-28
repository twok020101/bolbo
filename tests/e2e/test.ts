import { readdirSync } from 'node:fs';
import { test as base, expect, type Locator } from '@playwright/test';

export * from '@playwright/test';

/** How many books we have. One of them lies open above the shelf until someone reads another. */
export const BOOKS = readdirSync('stories').length;

/** The address of a home that nobody else has. */
export const newHome = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join('.')}`;

/** Each test is at a home of its own: the app counts what one network does in a minute, and the tests are fast. */
export const test = base.extend({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright wants to see which others it uses, and it uses none.
  extraHTTPHeaders: ({}, use) => use({ 'cf-connecting-ip': newHome() }),
});

/**
 * Taps something on the page under a video, once that page has stopped moving. Playwright tries to scroll to a button that
 * moves, and here that would bring the next reel.
 */
export async function tapOnceStill(button: Locator) {
  await expect(button).toBeVisible();
  await button.evaluate((it) => {
    const moving = it.closest('.floorpage')?.getAnimations({ subtree: true }) ?? [];
    return Promise.allSettled(moving.map(({ finished }) => finished));
  });
  await button.click();
}

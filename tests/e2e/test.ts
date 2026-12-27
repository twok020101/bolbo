import { test as base } from '@playwright/test';

export * from '@playwright/test';

/** The address of a home that nobody else has. */
export const newHome = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join('.')}`;

/** Each test is at a home of its own: the app counts what one network does in a minute, and the tests are fast. */
export const test = base.extend({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright wants to see which others it uses, and it uses none.
  extraHTTPHeaders: ({}, use) => use({ 'cf-connecting-ip': newHome() }),
});

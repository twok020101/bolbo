import { expect, it } from 'vitest';
import { words } from '../../web/words.ts';

it('counts the other people who liked it', () => {
  const [hi, en] = [words.hi.watch.liked, words.en.watch.liked];
  expect([0, 1, 2].map(en)).toEqual(['You', 'You and 1 other', 'You and 2 others']);
  expect([0, 1, 2].map(hi)).toEqual(['आप', 'आप और 1 और', 'आप और 2 लोग']);
});

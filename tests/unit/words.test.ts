import { expect, it } from 'vitest';
import { words } from '../../web/words.ts';

it('counts the other people who liked it', () => {
  const [hi, en] = [words.hi.watch.liked, words.en.watch.liked];
  expect([0, 1, 2].map(en)).toEqual(['You', 'You and 1 other', 'You and 2 others']);
  expect([0, 1, 2].map(hi)).toEqual(['आप', 'आप और 1 और', 'आप और 2 लोग']);
});

/** Every line in a group of words, with something in its gaps. */
function linesIn(group: object): string[] {
  return Object.values(group).flatMap((line) =>
    typeof line === 'string' ? [line] : typeof line === 'function' ? [line('X')] : linesIn(line),
  );
}

it('says no more than eight words at once, on the opening and the shelf, and about sending a book', () => {
  const lines = [words.hi, words.en].flatMap(({ open, shelf, read, tell }) =>
    linesIn({ open, shelf, send: read.send, ready: tell.ready }),
  );
  const sentences = lines.flatMap((line) => line.split(/(?<=[.।?])\s/));
  expect(sentences.filter((sentence) => sentence.split(/\s+/).length > 8)).toEqual([]);
});

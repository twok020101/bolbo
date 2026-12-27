import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Book } from '../../shared/book.ts';
import { dueIn, keepEnd, keepWord, putAway } from '../../web/book/again.ts';
import { dayOf } from '../../web/book/day.ts';
import { forgetBook, keptIn } from '../../web/book/kept.ts';

/** What comes back of a book, and when. */

const section = (n: number) => ({ n, from: [0, 0] });
const book = {
  id: 'alice',
  title: { en: 'One', hi: 'एक' },
  sections: [section(101), section(102)],
} as unknown as Book;
const other = { ...book, id: 'sherlock-holmes' };
const word = {
  word: '“Peevish,”',
  sentence: ' He was “peevish,” he said. ',
  lang: 'en',
  meaning: 'easily cross',
};

const inDays = (days: number) => vi.setSystemTime(new Date(2026, 11, 27 + days, 9));

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, text: string) => kept.set(name, text),
    removeItem: (name: string) => kept.delete(name),
  });
  vi.useFakeTimers();
  inDays(0);
});
afterEach(() => {
  for (const { id } of [book, other]) forgetBook(id);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('begins a new day at midnight, by the clock of the phone', () => {
  expect(dayOf(new Date(2026, 11, 28, 0, 1)) - dayOf(new Date(2026, 11, 27, 23, 59))).toBe(1);
  expect(dayOf(new Date(2026, 11, 27, 0, 1))).toBe(dayOf(new Date(2026, 11, 27, 23, 59)));
});

it('brings back a word at once, without the marks around it, and later each time they knew it', () => {
  keepWord(book.id, word);
  keepWord(book.id, word);
  const seen: number[] = [];
  for (let day = 0; day < 60; day++) {
    inDays(day);
    const [card, ...more] = dueIn([book]);
    if (!card) continue;
    expect(more).toEqual([]);
    expect(card).toMatchObject({
      kind: 'word',
      learnt: { word: 'Peevish', sentence: 'He was “peevish,” he said.' },
    });
    seen.push(day);
    putAway(card, true);
  }
  expect(seen).toEqual([0, 1, 4, 11, 32]);
  expect(keptIn(book.id).learnt).toEqual([]);
});

it('brings back tomorrow what they no longer knew', () => {
  keepEnd(book.id, 101);
  const [card] = dueIn([book]);
  if (card) putAway(card, false);
  expect(dueIn([book])).toEqual([]);
  inDays(1);
  expect(dueIn([book])).toMatchObject([{ kind: 'section', n: 101, which: 1 }]);
});

it('asks something else about a section the next time, and nothing more in the end', () => {
  keepEnd(book.id, 101);
  const asked: number[] = [];
  for (let day = 0; day < 60; day++) {
    inDays(day);
    // They open the last page again on every day.
    keepEnd(book.id, 101);
    for (const card of dueIn([book])) {
      if (card.kind === 'section') asked.push(card.which);
      putAway(card, true);
    }
  }
  expect(asked).toEqual([1, 2, 1, 2, 1]);
});

it('brings three sections and three words at most, in turns, from the first book on', () => {
  for (const { id } of [other, book]) {
    keepEnd(id, 101);
    keepEnd(id, 102);
    for (const one of ['a', 'b', 'c', 'd']) keepWord(id, { ...word, word: one });
  }
  const cards = dueIn([book, other]);
  expect(cards.map(({ kind }) => kind)).toEqual(['section', 'word', 'section', 'word', 'section', 'word']);
  expect(cards.map((card) => card.book.id)).toEqual([
    'alice',
    'alice',
    'alice',
    'alice',
    'sherlock-holmes',
    'alice',
  ]);
});

it('keeps no more than sixty words of a book, the newest ones', () => {
  for (let i = 0; i < 70; i++) keepWord(book.id, { ...word, word: `word${i}` });
  expect(keptIn(book.id).learnt).toHaveLength(60);
  expect(keptIn(book.id).learnt?.at(-1)?.word).toBe('word69');
});

it('asks nothing about a book that someone brought, because nobody in it can ask', () => {
  const own = { ...book, id: 'u-0123456789abcdef' };
  keepEnd(own.id, 101);
  keepWord(own.id, word);
  expect(dueIn([own])).toMatchObject([{ kind: 'word' }]);
  forgetBook(own.id);
});

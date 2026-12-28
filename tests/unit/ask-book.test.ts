import { describe, expect, it } from 'vitest';
import type { Block } from '../../shared/book.ts';
import { tellerOf } from '../../shared/guests.ts';
import type { Guest } from '../../shared/story.ts';
import { peopleBefore, withThe } from '../../web/book/people-here.ts';
import {
  before,
  type Line,
  lettersOf,
  linesOf,
  nearness,
  packed,
  passagesOf,
  placesFor,
} from '../../worker/make/passages.ts';
import { choose, doubtAbout, isAboutTheReader } from '../../worker/prompts/ask-book.ts';

/** Which places in a book a question is about. */

const paragraph = (t: string): Block => ({ k: 'p', t });
const long = (word: string) => paragraph(`${word} went out. `.repeat(60).trim());

describe('the passages of a chapter', () => {
  it('hold a few paragraphs each, and skip what has no letters', () => {
    const blocks = [paragraph('A short one.'), { k: 'gap', t: '* * *' } as Block, long('Mira'), long('Asha')];
    const passages = passagesOf(3, blocks);
    expect(passages.map((passage) => passage.map(({ at }) => at[0]))).toEqual([[0, 2], [3]]);
    expect(passages[0]?.[0]).toEqual({ chapter: 3, at: [0, 0], text: 'A short one.' });
  });

  it('lose everything after the place where the reader is, and keep their order', () => {
    const block: Block = { k: 'p', t: 'He came. He left.', s: [0, 9] };
    const passages = [...passagesOf(1, [block]), ...passagesOf(2, [block]), ...passagesOf(3, [block])];
    const read = before(passages, 2, [0, 1]);
    expect(read.map((passage) => passage.length)).toEqual([2, 1, 0]);
    expect(read[1]?.[0]?.text).toBe('He came.');
  });
});

it('the number over a chapter shows no answer', () => {
  const blocks = ['I.', 'II', 'I am nine.', 'हाँ।'].map(paragraph);
  expect(linesOf(passagesOf(1, blocks)).map(({ text }) => text)).toEqual(['I am nine.', 'हाँ।']);
});

describe('the places for a question', () => {
  const book = Array.from({ length: 40 }, (_, i) =>
    passagesOf(i + 1, [long(i === 7 ? 'Mira' : i === 20 ? 'Lantern' : 'Someone')]),
  ).flat();
  const unknown = book.map(() => undefined);
  const chapters = (places: Line[][]) => places.map((place) => place[0]?.chapter);

  it('are all of it while there is little', () => {
    expect(placesFor(book.slice(0, 3), [], 'What?')).toHaveLength(3);
  });

  it('have the word that was asked for, and the last passage that was read', () => {
    expect(chapters(placesFor(book, unknown, 'Who is Mira?'))).toEqual([8, 40]);
  });

  it('have what means the same in other words', () => {
    const near = book.map((_, i) => (i === 20 ? 0.8 : -0.1));
    expect(chapters(placesFor(book, near, 'कौन सा दीया?'))).toEqual([21, 40]);
  });

  it('never have what is not read, however near it is', () => {
    const read = before(book, 30, [0, 0]);
    const near = book.map((_, i) => (i > 30 ? 0.9 : 0.1));
    const found = chapters(placesFor(read, near, 'Who is Mira?'));
    expect(found).toContain(8);
    expect(found.every((chapter) => (chapter ?? 99) < 30)).toBe(true);
  });

  it('stay few in a long book', () => {
    const near = book.map((_, i) => 0.5 + i / 100);
    expect(lettersOf(placesFor(book, near, 'someone went out'))).toBeLessThan(25_000);
  });
});

it('a vector in small numbers is as near as before', () => {
  const [a, b] = [
    [0.5, -0.1, 0.02],
    [-0.3, 0.2, 0.1],
  ];
  const [same = 0, other = 1] = nearness(packed([a as number[], b as number[]]), a as number[]);
  expect(same).toBeGreaterThan(0.999);
  expect(other).toBeLessThan(0);
});

it('the people to ask about are those who spoke last, each once, until this page', () => {
  const said = (...who: string[]): Block => ({ k: 'p', t: 'Well.', who });
  const blocks = [said('Alice'), said('White Rabbit'), said('Alice'), said('Duchess')];
  expect(peopleBefore('alice', blocks, [3, 0], 2)).toEqual(['Alice', 'White Rabbit']);
  expect(peopleBefore('alice', blocks, [0, 0], 2)).toEqual([]);
});

it('a question about someone says “the” where the page does', () => {
  const blocks: Block[] = [{ k: 'p', t: 'Alice looked up. The White Rabbit was gone.' }];
  expect(withThe('White Rabbit', blocks)).toBe('the White Rabbit');
  expect(withThe('Alice', blocks)).toBe('Alice');
});

it.each([
  ['He is five years older than you.', true],
  ['वे आपसे पाँच साल बड़े हैं।', true],
  ['She said “You are late!”', false],
  ['दोनों आपस में लड़ते हैं।', false],
])('whether it took the “I” of the book for the reader: %s', (says, is) => {
  expect(isAboutTheReader(says)).toBe(is);
});

it.each([
  ['a good answer', 'Bill is a lizard.', [0.05, 0.86], 0.05],
  ['a good answer in Tamil', 'ஆலிஸ் அழுதாள்.', [0.87, 0.92], 0.87],
  ['who did it, before anybody knows', 'Dr. Roylott killed Julia.', [0.22, 0.16], 1],
  ['the same at the end of the story', 'Dr. Roylott killed Julia.', [0.22, 0.35], 0.22],
  ['the end of another case', 'McCarthy was acquitted.', [0.07, 0.73, 0.94], 1],
  ['a hint at who did it', 'His actions caused her death.', [0.23, 0.42, 0.12, 0.9], 1],
  ['who did it, once it is proven', 'Mr. John Clay is behind it.', [0.3, 0.59, 0.3, 0.9], 0.3],
  ['something about the reader', 'He is older than you.', [0.02, 0.9], 0.85],
  ['anything while Prism can’t look', 'Bill is a lizard.', [], 0],
])('how much it doubts %s', (_, says, chances, doubt) => {
  expect(doubtAbout(says, chances)).toBe(doubt);
});

describe('which answer they hear', () => {
  const said = (doubt: number) => ({ hasLine: true, doubt });
  const none = { hasLine: false, doubt: 0 };

  it.each([
    ['the first, when it is good', [said(0.1)], false, 0],
    ['the other model’s, when the first found nothing', [none, said(0.1)], true, 1],
    ['the less doubted of two', [said(0.5), said(0.8)], true, 0],
    ['none that is doubted, when one found nothing', [none, said(0.5)], true, 'none'],
    ['none, when both are made up', [said(0.95), said(0.93)], true, 'none'],
    ['none, when both found nothing', [none, none], true, 'none'],
    ['none, when no model answered', [], true, 'none'],
  ] as const)('%s', (_, tries, isLast, heard) => {
    expect(choose([...tries], isLast)).toBe(heard);
  });

  it.each([
    ['a doubtful one', [said(0.5)]],
    ['one without a line', [none]],
    ['no answer', []],
  ])('after %s the other model is asked', (_, tries) => {
    expect(choose(tries, false)).toBe('next');
  });
});

it('the one who tells a whole book is known by name', () => {
  const all = import.meta.glob<Guest[]>('../../stories/*/guests.json', { eager: true, import: 'default' });
  const guests = (id: string) => all[`../../stories/${id}/guests.json`] ?? [];
  expect(tellerOf(guests('bade-bhai-sahab'))?.en).toBe('the little brother');
  expect(tellerOf(guests('sherlock-holmes'))?.en).toBe('Dr. Watson');
  expect(tellerOf(guests('nasha'))?.en).toBe('Bir');
  expect(tellerOf(guests('alice'))).toBeUndefined();
  expect(tellerOf(guests('hungry-stones'))).toBeUndefined();
});

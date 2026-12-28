import { describe, expect, it } from 'vitest';
import type { Block, Book, Section } from '../../shared/book.ts';
import { wordsFrom } from '../../web/book/page-words.ts';

const blocks: Block[] = [
  { k: 'p', t: 'One two. Three four.', s: [0, 9] },
  { k: 'gap', t: '' },
  { k: 'p', t: 'Five — six.', s: [0] },
  { k: 'p', t: 'Seven.', s: [0] },
];
const section = (n: number, from: Section['from'], tellable: boolean): Section => ({
  n,
  from,
  words: 1,
  tellable,
});
const book = (...sections: Section[]) =>
  ({ id: 'b', title: { hi: '', en: '' }, author: { hi: '', en: '' }, chapters: [{}], sections }) as Book;
const said = (book: Book, from: Section['from']) => wordsFrom(book, 1, blocks, from).map(({ text }) => text);

describe('the words that someone reads aloud', () => {
  it('end where it is their turn to tell', () => {
    const two = book(section(101, [0, 0], true), section(102, [3, 0], true));
    expect(said(two, [0, 0])).toEqual(['One', 'two.', 'Three', 'four.', 'Five —', 'six.']);
    expect(said(two, [3, 0])).toEqual(['Seven.']);
  });

  it('go on over a section that can only be read', () => {
    const two = book(section(101, [0, 0], false), section(102, [3, 0], false));
    expect(said(two, [0, 1])).toEqual(['Three', 'four.', 'Five —', 'six.', 'Seven.']);
  });

  it('know where they stand', () => {
    const words = wordsFrom(book(section(101, [0, 0], true)), 1, blocks, [0, 1]);
    expect(words[1]).toEqual({ text: 'four.', from: [0, 1, 6], to: [0, 1, 11] });
  });
});

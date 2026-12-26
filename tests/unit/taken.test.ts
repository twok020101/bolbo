import { describe, expect, it } from 'vitest';
import type { Block } from '../../shared/book.ts';
import { type Mark, stretchOf, withMark, withoutMarks } from '../../web/book/kept.ts';
import { type Stretch, textOf, touches, upTo, wholeSentences } from '../../web/book/taken.ts';

const blocks: Block[] = [
  { k: 'p', t: 'One came. Two went away. ', s: [0, 10] },
  { k: 'p', t: 'Three stayed.' },
];
const WENT: Stretch = { from: [0, 1, 4], to: [0, 1, 8] };
const STAYED: Stretch = { from: [1, 0, 6], to: [1, 0, 13] };

describe('a piece of text', () => {
  it('is the same whichever end it was taken from', () => {
    expect(upTo(STAYED, WENT)).toEqual(upTo(WENT, STAYED));
    expect(textOf(blocks, upTo(STAYED, WENT))).toBe('went away.  Three stayed.');
    expect(textOf(blocks, WENT)).toBe('went');
  });

  it('grows to whole sentences', () => {
    expect(textOf(blocks, wholeSentences(WENT))).toBe('Two went away.');
  });

  it('touches another only when they share a letter', () => {
    expect(touches(WENT, wholeSentences(WENT))).toBe(true);
    expect(touches(WENT, { from: WENT.to, to: STAYED.to })).toBe(false);
  });
});

describe('highlights', () => {
  const mark = ({ from: [block, sentence, letter], to }: Stretch, lang = 'en'): Mark => ({
    chapter: 1,
    at: [block, sentence],
    letter,
    to,
    lang,
    t: '',
  });

  it('take the place of those they touch, and stay in the order of the book', () => {
    const [went, stayed] = [mark(WENT), mark(STAYED)];
    expect(withMark([stayed], went)).toEqual([went, stayed]);
    const all = mark(upTo(WENT, STAYED));
    expect(withMark([went, stayed], all)).toEqual([all]);
    expect(withMark([went], { ...all, chapter: 2 })).toHaveLength(2);
    expect(withMark([went], mark(WENT, 'hi'))).toHaveLength(2);
    expect(withoutMarks([went, stayed], [went])).toEqual([stayed]);
  });

  it('cover the whole sentence on a page in another language, and when they are from an older version', () => {
    expect(stretchOf(mark(WENT), 'hi')).toEqual(wholeSentences(WENT));
    const old: Mark = { chapter: 1, at: [0, 1], lang: 'en', t: '' };
    expect(textOf(blocks, stretchOf(old))).toBe('Two went away.');
  });
});

import { describe, expect, it } from 'vitest';
import type { PaperLine } from '../../shared/api.ts';
import { sentencesOf } from '../../shared/book.ts';
import { paperBook } from '../../web/book/paper.ts';
import { linesOf } from '../../worker/make/photo-lines.ts';

/** From the photo of a page to a page that can be read here. */

const block = (layout_tag: string, text: string, reading_order = 1) => ({ layout_tag, text, reading_order });
const p = (t: string): PaperLine => ({ k: 'p', t });

describe('the words of one page', () => {
  it('come in the order they are read, without what stands around them', () => {
    const lines = linesOf([
      block('page-number', '12', 5),
      block('paragraph', 'Second.', 3),
      block('Section Title', '## The River', 1),
      block('image', 'A drawing of a boat', 4),
      block('header', 'MY BOOK', 0),
      block('paragraph', 'First.', 2),
    ]);
    expect(lines).toEqual([{ k: 'h2', t: 'The River' }, p('First.'), p('Second.')]);
  });

  it('are whole again where a line of print ended', () => {
    const [english, hindi] = linesOf([
      block('paragraph', 'The road was emp-\nty and\nlong. He was well-known.'),
      block('paragraph', 'वह <b>घर</b> से\nनिकल गई।', 2),
    ]);
    expect(english?.t).toBe('The road was empty and long. He was well-known.');
    expect(hindi?.t).toBe('वह घर से निकल गई।');
  });

  it('are none on a photo of something else', () => {
    expect(linesOf([block('photograph', 'A cat on a chair'), block('paragraph', ' 12 — ')])).toEqual([]);
  });
});

describe('a book from paper pages', () => {
  const book = (...pages: PaperLine[][]) => paperBook(pages, 'en', 'Paper pages, 27 December');
  const texts = (...pages: PaperLine[][]) => book(...pages).chapters[0]?.blocks.map(({ t }) => t);

  it('goes on with a sentence that the paper cut in two', () => {
    expect(texts([p('He sat in his boat and')], [p('waited. Then it rained.')])).toEqual([
      'He sat in his boat and waited. Then it rained.',
    ]);
    expect(texts([p('The road was emp-')], [p('ty.')])).toEqual(['The road was empty.']);
    expect(texts([p('“Come in.”')], [p('She came in.')])).toEqual(['“Come in.”', 'She came in.']);
    expect(texts([p('आशा ने दीया उठाया।')], [p('वह चली।')])).toHaveLength(2);
    expect(texts([{ k: 'h2', t: 'The Lamp' }], [p('Asha took it.')])).toHaveLength(2);
  });

  it('is named by its first heading, or by the day', () => {
    expect(book([{ k: 'h2', t: 'The Lamp' }, p('Asha took it.')]).title).toBe('The Lamp');
    expect(book([p('Asha took it.')]).title).toBe('Paper pages, 27 December');
  });

  it('knows where its sentences start', () => {
    const [block] = book([p('Asha took it. She left.')]).chapters[0]?.blocks ?? [];
    expect(block && sentencesOf(block)).toEqual(['Asha took it. ', 'She left.']);
  });

  it('is none without words', () => {
    expect(() => book([])).toThrow('no-words');
  });
});

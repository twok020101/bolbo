import { describe, expect, it } from 'vitest';
import type { PaperLine } from '../../shared/api.ts';
import { sentencesOf } from '../../shared/book.ts';
import { leanOf } from '../../web/book/level.ts';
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

  it('keep the hyphen in Hindi, and no gap before the end of a sentence', () => {
    const [line] = linesOf([block('paragraph', 'सामा-\nजिक व्यवस्था में, राज- कर्मचारी थे ।\nछोटे-बड़े सब ।')]);
    expect(line?.t).toBe('सामा-जिक व्यवस्था में, राज-कर्मचारी थे। छोटे-बड़े सब।');
  });

  it('are none on a photo of something else', () => {
    expect(linesOf([block('photograph', 'A cat on a chair'), block('paragraph', ' 12 — ')])).toEqual([]);
  });
});

describe('a page that leans', () => {
  const [width, height] = [500, 700];
  /** Lines of print, darker towards the right like a page in a shadow. */
  const pageAt = (degrees: number, ink = 0.4) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    return Uint8Array.from({ length: width * height }, (_, i) => {
      const [x, y] = [i % width, Math.floor(i / width)];
      const line = Math.round(y - x * slope);
      const isInk = x > 60 && x < 440 && line > 80 && line < 600 && line % 20 < 6 && x % 9 < 6;
      return (220 - x / 5) * (isInk ? ink : 1);
    });
  };

  it.each([-7.3, -4, 0, 1.2, 4, 10])('is found out: %s degrees', (degrees) => {
    expect(Math.abs(leanOf(pageAt(degrees), width, height) - degrees)).toBeLessThan(0.3);
  });

  it('stays as it is without lines of print', () => {
    expect(leanOf(pageAt(4, 1), width, height)).toBe(0);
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
    expect(texts([p('शहर के राज-')], [p('कर्मचारी आए।')])).toEqual(['शहर के राज-कर्मचारी आए।']);
    expect(texts([p('“Come in.”')], [p('She came in.')])).toEqual(['“Come in.”', 'She came in.']);
    expect(texts([p('आशा ने दीया उठाया।')], [p('वह चली।')])).toHaveLength(2);
    expect(texts([{ k: 'h2', t: 'The Lamp' }], [p('Asha took it.')])).toHaveLength(2);
  });

  it('has what stands on top of every page only once', () => {
    const top: PaperLine = { k: 'h2', t: 'THE LAMP' };
    expect(texts([top, p('He sat in his boat and')], [top, p('waited.')])).toEqual([
      'THE LAMP',
      'He sat in his boat and waited.',
    ]);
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

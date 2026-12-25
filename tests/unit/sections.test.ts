import { describe, expect, it } from 'vitest';
import { type Block, sentencesOf } from '../../shared/book.ts';
import { bestOf, cutBook, findCuts, sectionsAt, sectionWords } from '../../shared/sections.ts';
import { countWords, sentenceStarts } from '../../shared/sentences.ts';

const p = (t: string): Block => ({ k: 'p', t, s: sentenceStarts(t, 'en') });
const gap: Block = { k: 'gap', t: '' };
/** 20 words that say nothing about where to stop. */
const plain = p(
  'Rain fell on the grey roofs of the town, and people walked past the old shop without a word.',
);
const many = (count: number, block = plain) => Array.from({ length: count }, () => block);
const startsOf = (blocks: Block[], target: number) =>
  cutBook([{ blocks }], target).sections.map(({ from }) => from);

describe('where a section ends', () => {
  it('leaves a short chapter whole', () => {
    expect(cutBook([{ blocks: many(10) }, { blocks: many(3) }], 200)).toEqual({
      sections: [
        { n: 101, from: [0, 0], words: 190, tellable: false },
        { n: 201, from: [0, 0], words: 57, tellable: false },
      ],
      cuts: [],
    });
  });

  it('stops where time moves on', () => {
    const blocks = many(20);
    blocks[11] = p(
      'The next morning rain fell on the grey roofs, and people walked past the old shop again.',
    );
    expect(startsOf(blocks, 200)).toEqual([
      [0, 0],
      [11, 0],
    ]);
  });

  it('does not stop in the middle of a conversation', () => {
    const blocks = many(20);
    for (const at of [9, 10, 11])
      blocks[at] = p('“I walked past the old shop,” she said, “and nobody there had a word for me.”');
    const [, second] = startsOf(blocks, 200);
    expect([9, 10, 11]).not.toContain(second?.[0]);
  });

  it('uses the pauses of the writer, and keeps a heading with its text', () => {
    const blocks = [...many(8), gap, ...many(8), { k: 'h3', t: 'II' } as Block, ...many(8)];
    expect(startsOf(blocks, 200)).toEqual([
      [0, 0],
      [9, 0],
      [17, 0],
    ]);
    // Not when a section would be too short.
    expect(startsOf([...many(2), gap, ...many(8)], 200)).toEqual([[0, 0]]);
  });

  it('cuts a very long paragraph between two sentences', () => {
    const long = p(
      many(20)
        .map(({ t }) => t)
        .join(' '),
    );
    const [, second] = startsOf([long], 200);
    expect(second?.[0]).toBe(0);
    expect(second?.[1]).toBeGreaterThan(5);
  });

  it('never cuts a verse', () => {
    const verse: Block = {
      k: 'verse',
      t: many(20)
        .map(({ t }) => t)
        .join('\n'),
      s: [0, 5, 10],
    };
    expect(startsOf([verse], 100)).toEqual([[0, 0]]);
  });

  it('gives a model up to four places in reading order, each a real sentence', () => {
    const blocks = many(60);
    const cuts = findCuts(blocks, 300);
    expect(cuts).toHaveLength(3);
    for (const stops of cuts) {
      expect(stops.length).toBeGreaterThan(1);
      expect(stops.length).toBeLessThanOrEqual(4);
      expect(stops.map(({ words }) => words)).toEqual(
        stops.map(({ words }) => words).toSorted((a, b) => a - b),
      );
      expect(stops.every(({ from: [block, sentence] }) => sentencesOf(blocks[block] ?? gap)[sentence])).toBe(
        true,
      );
      expect(stops).toContain(bestOf(stops));
    }
  });

  it('counts the words between any places a model picks', () => {
    const blocks = [p('One two. Three four five.'), gap, p('Six. Seven eight.')];
    const sections = sectionsAt(3, blocks, [
      [2, 1],
      [0, 1],
    ]);
    expect(sections.map(({ n, from, words }) => [n, from, words])).toEqual([
      [301, [0, 0], 2],
      [302, [0, 1], 4],
      [303, [2, 1], 2],
    ]);
    expect(sections.reduce((sum, { words }) => sum + words, 0)).toBe(
      countWords(blocks.map(({ t }) => t).join(' ')),
    );
  });
});

it('knows how long a section is in each kind of book', () => {
  expect(sectionWords(30_000)).toBe(900);
  expect(sectionWords(104_000)).toBe(1500);
  expect(sectionWords(104_000, 'children')).toBe(600);
  expect(sectionWords(5000, 'poems')).toBe(250);
});

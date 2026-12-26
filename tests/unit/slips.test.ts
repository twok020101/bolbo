import { describe, expect, it } from 'vitest';
import type { Block } from '../../shared/book.ts';
import { blockOf } from '../../shared/retold.ts';
import { bitsOf, slicesOf } from '../../web/book/slices.ts';

/** What is in each sentence of a paragraph that we retold. */
const inEach = (paragraph: string, lang: 'hi' | 'en' = 'hi') => {
  const block = blockOf(paragraph, lang);
  return (block.s ?? [0]).map((_, i) => bitsOf(block, i));
};

describe('a harder word', () => {
  it('is not in a paragraph without marks', () => {
    expect(inEach('“कहाँ थे?”')).toEqual([[{ t: '“कहाँ थे?”' }]]);
  });

  it('is found wherever it is, and nothing around it is lost', () => {
    expect(inEach('{दरजे|क्लास} में {प्रथम|पहले नंबर पर} आया।')).toEqual([
      [{ t: 'दरजे', meaning: 'क्लास' }, { t: ' में ' }, { t: 'प्रथम', meaning: 'पहले नंबर पर' }, { t: ' आया।' }],
    ]);
  });

  it('keeps what touches it', () => {
    expect(inEach('go home and play {gulli-danda|a street game with two sticks}!” I cry.', 'en')).toEqual([
      [
        { t: 'go home and play ' },
        { t: 'gulli-danda', meaning: 'a street game with two sticks', after: '!”' },
        { t: ' ' },
      ],
      [{ t: 'I cry.' }],
    ]);
  });

  it('can be several words', () => {
    expect(inEach('a {cut kite|a kite whose string has been cut} comes', 'en')).toEqual([
      [{ t: 'a ' }, { t: 'cut kite', meaning: 'a kite whose string has been cut' }, { t: ' comes' }],
    ]);
  });
});

it('finds italics, also when they go on in the next sentence', () => {
  const block: Block = { k: 'p', t: 'It was so. Very so, I say.', s: [0, 11], em: [[7, 18]] };
  expect(bitsOf(block, 0)).toEqual([{ t: 'It was ' }, { t: 'so. ', em: true }]);
  expect(bitsOf(block, 1)).toEqual([{ t: 'Very so', em: true }, { t: ', I say.' }]);
});

describe('slices', () => {
  const blocks: Block[] = [
    { k: 'p', t: 'One. Two. Three.', s: [0, 5, 10] },
    { k: 'p', t: 'Four.' },
    { k: 'p', t: 'Five. Six.', s: [0, 6] },
  ];
  const inside = (from: [number, number], to: [number, number]) =>
    slicesOf(blocks, from, to).map(({ at, sentences }) => [at, sentences]);

  it('are whole blocks when a section starts with one', () => {
    expect(inside([0, 0], [2, 0])).toEqual([
      [0, [0, 1, 2]],
      [1, [0]],
    ]);
  });

  it('share a block when a section starts in the middle of it', () => {
    expect(inside([0, 0], [0, 2])).toEqual([[0, [0, 1]]]);
    expect(inside([0, 2], [3, 0])).toEqual([
      [0, [2]],
      [1, [0]],
      [2, [0, 1]],
    ]);
  });
});

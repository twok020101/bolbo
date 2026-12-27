import { describe, expect, it } from 'vitest';
import { type Spot, sentencesOf } from '../../shared/book.ts';
import { breathAt, breathsOf, type Placed } from '../../shared/breaths.ts';
import alice from '../../stories/alice/chapter-1.json' with { type: 'json' };

const placed = (blocks: string[][]): Placed[] =>
  blocks.flatMap((sentences, block) => sentences.map((text, s) => ({ at: [block, s] as Spot, text })));
const LONG = `${'On and on it went, '.repeat(10)}and then it ended. `;

describe('what a voice says in one go', () => {
  it('is several sentences when they are short, and never of two paragraphs', () => {
    const breaths = breathsOf(placed([['Down. ', 'Down. ', LONG, 'Up. ', 'Up.'], ['Out.']]));
    expect(breaths.map(({ from, to }) => [from, to])).toEqual([
      [
        [0, 0],
        [0, 2],
      ],
      [
        [0, 3],
        [0, 4],
      ],
      [
        [1, 0],
        [1, 0],
      ],
    ]);
  });

  it('leaves out what has no words', () => {
    const breaths = breathsOf(placed([['One.'], ['* * *'], ['“…” ', 'Two.']]));
    expect(breaths.map(({ from }) => from)).toEqual([
      [0, 0],
      [2, 1],
    ]);
  });

  it('is found by any place in it, or before it', () => {
    const breaths = breathsOf(placed([['Down. ', 'Down. ', LONG, 'Up.'], ['* * *'], ['Out.']]));
    expect(breathAt(breaths, [0, 1])).toBe(0);
    expect(breathAt(breaths, [1, 0])).toBe(2);
    // After the last sentence of a section.
    expect(breathAt(breaths, [2, 0.5])).toBe(-1);
  });

  it('says every word of a real chapter once, and little enough to begin soon', () => {
    const blocks = alice.blocks.map((block) => sentencesOf(block as Parameters<typeof sentencesOf>[0]));
    const all = breathsOf(placed(blocks)).map(({ sentences }) => sentences.map(({ text }) => text).join(''));
    const words = (text: string) => text.match(/\p{L}+/gu);
    expect(words(all.join(' '))).toEqual(words(blocks.flat().join(' ')));
    // Lewis Carroll writes long sentences.
    expect(all.filter((text) => text.length > 600).length).toBeLessThan(all.length / 10);
    expect(Math.max(...all.map(({ length }) => length))).toBeLessThan(2400);
  });
});

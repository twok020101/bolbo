import { expect, it } from 'vitest';
import { linesBefore, linesOf, piecesOf } from '../../worker/make/lines.ts';

const line = (text: string, block = 0) => ({ text, block });

it('takes each line of a verse by itself, and nothing that is the same in every language', () => {
  expect(
    linesOf([['II.'], ['Needle and thread,\n  needle and thread,\n'], ['* * *'], ['She ran. ']]),
  ).toEqual([line('Needle and thread,', 1), line('needle and thread,', 1), line('She ran.', 3)]);
});

it('cuts a section after 350 words or 12 blocks', () => {
  const words = Array.from({ length: 40 }, () => line('ten words '.repeat(5)));
  expect(piecesOf(words).map((piece) => piece.length)).toEqual([35, 5]);
  const blocks = Array.from({ length: 30 }, (_, i) => line('She ran.', i));
  expect(piecesOf(blocks).map((piece) => piece.length)).toEqual([12, 12, 6]);
});

it('knows the two lines before a piece, and leaves out what is too long to send along', () => {
  const [a, b, c, d] = [line('One.'), line('Two.'), line('Three.'), line('Four.')];
  const long = line('x'.repeat(599));
  expect(linesBefore([a, b, c, d], [d])).toEqual(['Two.', 'Three.']);
  expect(linesBefore([a, b], [a, b])).toEqual([]);
  expect(linesBefore([long, b, c], [c])).toEqual(['Two.']);
  expect(linesBefore([a, line('x'.repeat(601)), c], [c])).toEqual([]);
});

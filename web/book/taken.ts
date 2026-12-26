import { type Block, compareSpots, type Spot, sentencesOf } from '../../shared/book.ts';

/** Pieces of a book's text that begin and end anywhere, such as a word that was tapped or a highlight. */

/** A letter in a chapter: its block, its sentence in that block, and its place in that sentence. */
export type Point = [block: number, sentence: number, letter: number];

/** From one letter up to another, which is no longer in it. */
export type Stretch = { from: Point; to: Point };

/** A word where someone put a finger or a pointer. With it comes what touches it, such as quotation marks. */
export type Word = Stretch & {
  word: string;
  /** Where the word itself begins in its sentence. */
  letter: number;
};

export const comparePoints = (a: Point, b: Point): number =>
  compareSpots([a[0], a[1]], [b[0], b[1]]) || a[2] - b[2];

export const spotOf = ([block, sentence]: Point): Spot => [block, sentence];

export const touches = (a: Stretch, b: Stretch): boolean =>
  comparePoints(a.from, b.to) < 0 && comparePoints(b.from, a.to) < 0;

export const isSame = (a: Stretch, b: Stretch): boolean =>
  comparePoints(a.from, b.from) === 0 && comparePoints(a.to, b.to) === 0;

/** Everything from one to the other, whichever comes first. */
export const upTo = (a: Stretch, b: Stretch): Stretch => ({
  from: comparePoints(a.from, b.from) <= 0 ? a.from : b.from,
  to: comparePoints(a.to, b.to) >= 0 ? a.to : b.to,
});

/** The sentences that it touches, whole. */
export const wholeSentences = ({ from, to }: Stretch): Stretch => ({
  from: [from[0], from[1], 0],
  to: [to[0], to[1], Number.MAX_SAFE_INTEGER],
});

/** Its text, in `blocks`, which are the whole chapter. */
export function textOf(blocks: Block[], { from, to }: Stretch): string {
  return blocks
    .slice(from[0], to[0] + 1)
    .map((block, i) => {
      const at = from[0] + i;
      return sentencesOf(block)
        .map((sentence, s) => {
          const isAfterStart = compareSpots([at, s], spotOf(from));
          const isBeforeEnd = compareSpots([at, s], spotOf(to));
          if (isAfterStart < 0 || isBeforeEnd > 0) return '';
          return sentence.slice(isAfterStart === 0 ? from[2] : 0, isBeforeEnd === 0 ? to[2] : undefined);
        })
        .join('');
    })
    .join(' ')
    .trim();
}

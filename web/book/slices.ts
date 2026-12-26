import {
  type Block,
  type Book,
  chapterOf,
  compareSpots,
  type Section,
  type Spot,
  sectionsIn,
} from '../../shared/book.ts';

/** How a chapter is laid out: which sentences belong together, and what is inside a sentence. */

/** A block, or the sentences of it that belong to one section. */
export type Slice = {
  block: Block;
  /** Its number in the chapter. */
  at: number;
  sentences: number[];
};

/** Where a section ends: where the next one in its chapter starts, or after the last block. */
export const endOf = (book: Book, { n }: Section, blocks: Block[]): Spot =>
  sectionsIn(book, chapterOf(n)).find((section) => section.n > n)?.from ?? [blocks.length, 0];

/** What stands between two places in a chapter. */
export function slicesOf(blocks: Block[], from: Spot, to: Spot): Slice[] {
  return blocks.slice(from[0], to[0] + 1).flatMap((block, i) => {
    const at = from[0] + i;
    const sentences = (block.s ?? [0]).flatMap((_, s) =>
      compareSpots([at, s], from) >= 0 && compareSpots([at, s], to) < 0 ? s : [],
    );
    return sentences.length > 0 ? { block, at, sentences } : [];
  });
}

/** Plain or in italics, or a harder word with an easier one. A comma `after` that word belongs on the same line. */
export type Bit = { t: string; em?: true; meaning?: string; after?: string };

/** A sentence, cut where italics or a harder word begin and end. */
export function bitsOf({ t, s = [0], em = [], words = [] }: Block, sentence: number): Bit[] {
  const [from, to] = [s[sentence] ?? 0, s[sentence + 1] ?? t.length];
  const inside = [...em, ...words].flatMap(([a, b]) => [a, b]).filter((edge) => edge > from && edge < to);
  const edges = [...new Set([from, ...inside, to])].sort((a, b) => a - b);

  const bits: Bit[] = [];
  for (const [i, a] of edges.slice(0, -1).entries()) {
    const b = edges[i + 1] ?? to;
    const meaning = words.find(([x, y]) => x === a && y === b)?.[2];
    const isEm = em.some(([x, y]) => x <= a && b <= y);
    const before = bits.at(-1);
    let text = t.slice(a, b);
    if (before?.meaning) {
      const touching = text.match(/^\S+/)?.[0] ?? '';
      if (touching) before.after = touching;
      text = text.slice(touching.length);
    }
    if (text) bits.push({ t: text, ...(isEm && { em: true }), ...(meaning && { meaning }) });
  }
  return bits;
}

/** What we have written about the word at this letter of a sentence. */
export function meaningAt(block: Block | undefined, sentence: number, letter: number): string | undefined {
  const at = (block?.s?.[sentence] ?? 0) + letter;
  return block?.words?.find(([from, to]) => from <= at && at < to)?.[2];
}

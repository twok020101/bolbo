import type { Block } from '../../shared/book.ts';
import { cut } from './line.ts';
import type { Draft, Pages } from './page.ts';

/** A footnote has a few paragraphs at most. A link to more than that leads to a chapter. */
const MOST_BLOCKS = 5;

/**
 * Finds the footnotes: short links to a later paragraph. Each moves to the block it belongs to, and its mark leaves the
 * text, so that a sentence reads as it was written. A second mark for the same note stays as it is. Returns the numbers of
 * the blocks that were notes.
 */
export function takeNotes({ blocks, places }: Pages, chapterStarts: Set<number>): Set<number> {
  const taken = new Set<number>();
  for (const [at, block] of blocks.entries()) {
    // From the last to the first, so that taking out one mark doesn't move the others.
    for (const { from, to, target } of block.links.toReversed()) {
      const [first, last] = places.get(target) ?? [0, 0];
      const isNote =
        first > at &&
        !taken.has(first) &&
        last - first <= MOST_BLOCKS &&
        !blocks[first]?.level &&
        !chapterStarts.has(first) &&
        block.t.length > to - from;
      if (!isNote) continue;
      const text = blocks.slice(first, last).map(textOfNote).filter(Boolean).join(' ');
      if (!text) continue;
      const notes: Block['notes'] = [[block.t.slice(from, to), text], ...(blocks[at]?.notes ?? [])];
      blocks[at] = { ...block, ...cut(blocks[at] ?? block, from, to), notes };
      for (let i = first; i < last; i++) taken.add(i);
    }
  }
  return taken;
}

/** Without its own mark at the start, and the arrow that leads back. */
function textOfNote({ t, links }: Draft): string {
  const [back] = links;
  const own = back?.from === 0 ? t.slice(back.to) : t;
  return own.replace(/^[\s.:)\]↑↩^]+|[\s↑↩]+$/gu, '');
}

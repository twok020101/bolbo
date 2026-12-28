import { type Book, type Spot, sectionOf } from '../../shared/book.ts';
import { dayOf } from './day.ts';
import { keptIn } from './kept.ts';

/** Fewer words than this are not worth telling again. */
const LEAST_WORDS = 150;
/** So many paragraphs into the first section, there is something to tell. */
const LEAST_BLOCKS = 8;

/** Whether enough stands before this place in the book to tell what happened. */
export function hasStoryBefore(book: Book, n: number, at: Spot): boolean {
  const here = sectionOf(book, n);
  if (!here || book.closed) return false;
  const before = book.sections.slice(0, book.sections.indexOf(here));
  return (
    at[0] - here.from[0] >= LEAST_BLOCKS || before.reduce((sum, { words }) => sum + words, 0) >= LEAST_WORDS
  );
}

/**
 * The first paragraph they haven't read, on a page that begins at this place. The page after a section begins half a
 * sentence later, which only this phone understands, and there all of the section was read.
 */
export const unreadAt = ([block, sentence]: Spot): Spot =>
  Number.isInteger(sentence) ? [block, sentence] : [block + 1, 0];

/** They open a book where they left it, on another day. */
export function isBack(book: Book, part: number): boolean {
  const { n, at, day } = keptIn(book.id);
  return n === part && at !== undefined && day !== undefined && day < dayOf() && hasStoryBefore(book, n, at);
}

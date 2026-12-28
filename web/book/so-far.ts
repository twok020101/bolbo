import { type Book, type Spot, sectionOf, storyUntil } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { dayOf } from './day.ts';
import { keptIn } from './kept.ts';

/** Fewer words than this are not worth telling again. */
const LEAST_WORDS = 150;
/** So many paragraphs into the first section of a book they brought, there is something to tell. */
const LEAST_BLOCKS = 8;

/** The page after a section begins half a sentence after its last one. Only this phone understands that. */
const isAfterIt = ([, sentence]: Spot) => !Number.isInteger(sentence);

/**
 * Whether enough stands before this place in the book to tell what happened. In our own books that is a section they
 * have finished: for each of them we wrote what happens in it.
 */
export function hasStoryBefore(book: Book, n: number, at: Spot): boolean {
  const here = sectionOf(book, n);
  if (!here || book.closed) return false;
  const before = storyUntil(book, n).slice(0, -1);
  if (!isUpload(book.id)) return before.length > 0 || isAfterIt(at);
  return (
    at[0] - here.from[0] >= LEAST_BLOCKS || before.reduce((sum, { words }) => sum + words, 0) >= LEAST_WORDS
  );
}

/** The first paragraph they haven't read, on a page that begins at this place. After a section all of it was read. */
export const unreadAt = (at: Spot): Spot => (isAfterIt(at) ? [at[0] + 1, 0] : at);

/** They open a book where they left it, on another day. */
export function isBack(book: Book, part: number): boolean {
  const { n, at, day } = keptIn(book.id);
  return n === part && at !== undefined && day !== undefined && day < dayOf() && hasStoryBefore(book, n, at);
}

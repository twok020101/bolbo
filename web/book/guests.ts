import type { Book } from '../../shared/book.ts';
import { chapterOf } from '../../shared/book.ts';
import type { Seen } from '../../shared/guests.ts';
import { ApiError, api } from '../api.ts';
import { guestsOf } from '../stories.ts';
import { keep, keptIn } from './kept.ts';
import { isSent, withBook } from './sent.ts';

/** Finds who can be talked with in a book of their own. Our server has to read that section once, and this phone keeps the answer. */

/** By book and section. */
const finding = new Map<string, Promise<Seen[]>>();

export function findGuests(book: Book, n: number): Promise<Seen[]> {
  const known = guestsOf(book.id, n);
  if (known) return Promise.resolve(known);
  const name = `${book.id}/${n}`;
  const before = finding.get(name);
  if (before) return before;
  const found = find(book, n).finally(() => finding.delete(name));
  finding.set(name, found);
  return found;
}

async function find(book: Book, n: number): Promise<Seen[]> {
  const { guests, never } = await withBook(book, chapterOf(n), () => api.guests(book.id, n));
  // They may have taken the book back in the meantime.
  if (!isSent(book)) throw new ApiError('gone');
  keep(book.id, never ? { guests: 'never' } : { guests: { ...known(book.id), [n]: guests } });
  return guests;
}

const known = (id: string) => {
  const { guests } = keptIn(id);
  return guests === 'never' ? {} : guests;
};

/** They are at the end of this section. So that nobody waits, we look before anyone asks: but only when they sent it. */
export function lookAhead(book: Book, n: number): void {
  // If it fails, it is tried again when they want to talk.
  if (isSent(book)) findGuests(book, n).catch(() => undefined);
}

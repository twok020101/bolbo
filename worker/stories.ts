import { type Book, sectionOf } from '../shared/book.ts';
import type { Character, Cue } from '../shared/story.ts';

/** The books on the shelf, without the texts of whole books, which would make the Worker big. */

const books = import.meta.glob<Book>('../stories/*/book.json', { eager: true, import: 'default' });
const cues = import.meta.glob<Cue>('../stories/*/{part,cue}-*.json', { eager: true, import: 'default' });

const casts = import.meta.glob<Character[]>('../stories/*/cast.json', { eager: true, import: 'default' });
/** As data addresses, which is how FLUX takes them. */
const sheets = import.meta.glob<string>('../stories/*/cast-*.jpg', {
  eager: true,
  import: 'default',
  query: '?inline',
});

export const bookOf = (id: string): Book | undefined => books[`../stories/${id}/book.json`];

/** What a telling of this section needs. Undefined when it can only be read. */
export function cueOf(id: string, n: number): Cue | undefined {
  const book = bookOf(id);
  if (!book || !sectionOf(book, n)?.tellable) return;
  return cues[`../stories/${id}/part-${n}.json`] ?? cues[`../stories/${id}/cue-${n}.json`];
}

/** The characters that are redrawn for each teller. None for a story whose puppets are the same for everyone. */
export const castOf = (story: string): Character[] => casts[`../stories/${story}/cast.json`] ?? [];

export const sheetOf = (story: string, { sheet }: Character): string =>
  sheets[`../stories/${story}/${sheet}`] ?? '';

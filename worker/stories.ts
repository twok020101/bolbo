import { type Book, type Chapter, sectionOf } from '../shared/book.ts';
import type { Character, Cue } from '../shared/story.ts';

/** The books on the shelf. The text of a whole book is loaded when it is needed, so that the Worker starts fast. */

const books = import.meta.glob<Book>('../stories/*/book.json', { eager: true, import: 'default' });
const cues = import.meta.glob<Cue>('../stories/*/{part,cue}-*.json', { eager: true, import: 'default' });
const chapters = import.meta.glob<Chapter>('../stories/*/chapter-*.json', { import: 'default' });

const casts = import.meta.glob<Character[]>('../stories/*/cast.json', { eager: true, import: 'default' });
/** As data addresses, which is how FLUX takes them. */
const sheets = import.meta.glob<string>('../stories/*/cast-*.jpg', {
  eager: true,
  import: 'default',
  query: '?inline',
});

export const bookOf = (id: string): Book | undefined => books[`../stories/${id}/book.json`];

/** Undefined when there is no such chapter, or when we retold it: then its text is in part-N.json. */
export const loadChapter = async (id: string, chapter: number): Promise<Chapter | undefined> =>
  chapters[`../stories/${id}/chapter-${chapter}.json`]?.();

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

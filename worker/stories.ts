import { type Book, type Chapter, sectionOf } from '../shared/book.ts';
import type { Character, Cue, Guest, Part } from '../shared/story.ts';
import { isUpload } from '../shared/upload.ts';
import { ownsBook } from './db/books.ts';
import type { Bindings } from './env.ts';
import { numbered, readBookFile } from './files.ts';

/**
 * Finds a book wherever it is: on the shelf, which is part of the Worker, or in R2 when someone uploaded it. The text of
 * a whole book on the shelf is loaded when it is needed, so that the Worker starts fast.
 */

const books = import.meta.glob<Book>('../stories/*/book.json', { eager: true, import: 'default' });
const cues = import.meta.glob<Cue>('../stories/*/{part,cue}-*.json', { eager: true, import: 'default' });
const chapters = import.meta.glob<Chapter>('../stories/*/chapter-*.json', { import: 'default' });

const guests = import.meta.glob<Guest[]>('../stories/*/guests.json', { eager: true, import: 'default' });
const casts = import.meta.glob<Character[]>('../stories/*/cast.json', { eager: true, import: 'default' });
/** As data addresses, which is how FLUX takes them. */
const sheets = import.meta.glob<string>('../stories/*/cast-*.jpg', {
  eager: true,
  import: 'default',
  query: '?inline',
});

/** Undefined when `me` may not open it: for everyone but its owner, an uploaded book isn't there. */
export async function bookFor(env: Bindings, me: string, id: string): Promise<Book | undefined> {
  if (!isUpload(id)) return books[`../stories/${id}/book.json`];
  if (!(await ownsBook(env.DB, me, id))) return;
  const [book, prepared] = await Promise.all([
    readBookFile(env.MEDIA, id, 'book'),
    numbered(env.MEDIA, id, 'cue'),
  ]);
  if (!book) return;
  const sections = book.sections.map((section) => ({
    ...section,
    tellable: prepared.numbers.has(section.n),
  }));
  return { ...book, sections };
}

/**
 * Only for a book that bookFor() has found. Undefined when there is no such chapter, or when we retold it: then its
 * text is in part-N.json.
 */
export async function loadChapter(env: Bindings, id: string, chapter: number): Promise<Chapter | undefined> {
  if (isUpload(id)) return (await readBookFile(env.MEDIA, id, `chapter-${chapter}`)) ?? undefined;
  return chapters[`../stories/${id}/chapter-${chapter}.json`]?.();
}

/** Only what we retold, which has its own words in each language. */
export const retoldOf = (id: string, n: number): Part | undefined =>
  cues[`../stories/${id}/part-${n}.json`] as Part | undefined;

/**
 * What a telling of this section needs. Undefined when it can only be read. This doesn't ask who wants to know, because
 * a family answers the question of a book that it can't open: only for a telling that they may add to, or for a book
 * that bookFor() has found.
 */
export async function cueOf(env: Bindings, id: string, n: number): Promise<Cue | undefined> {
  if (isUpload(id)) return (await readBookFile(env.MEDIA, id, `cue-${n}`)) ?? undefined;
  const book = books[`../stories/${id}/book.json`];
  if (!book || !sectionOf(book, n)?.tellable) return;
  return cues[`../stories/${id}/part-${n}.json`] ?? cues[`../stories/${id}/cue-${n}.json`];
}

/** Who can be talked with, in a book on the shelf. In an uploaded one, make/guests.ts finds them. */
export const guestsOf = (story: string): Guest[] => guests[`../stories/${story}/guests.json`] ?? [];

/** The characters that are redrawn for each teller. None for a story whose puppets are the same for everyone. */
export const castOf = (story: string): Character[] => casts[`../stories/${story}/cast.json`] ?? [];

export const sheetOf = (story: string, { sheet }: Character): string =>
  sheets[`../stories/${story}/${sheet}`] ?? '';

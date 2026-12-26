import type { BookOfTelling } from '../../shared/api.ts';
import { type Book, chapterOf, type Section } from '../../shared/book.ts';
import type { Cue } from '../../shared/story.ts';
import { bringStage } from '../stage/files.ts';

/**
 * What our server told us about books that people brought. Few of those who watch a video of one can open it, but
 * everyone sees its name, its puppets and its question. Call these before anything of it is on screen.
 */

/** A shelf book has all of it. */
export type Lines = Pick<Cue, 'question'> & Partial<Pick<Cue, 'start' | 'last' | 'soFar'>>;

const books = new Map<string, Book>();
const lines = new Map<string, Lines>();

/** One that isn't on this phone. */
export const closedBook = (id: string): Book | undefined => books.get(id);
export const linesOf = (id: string, n: number): Lines | undefined => lines.get(`${id}/${n}`);

/** Its title may be all we know. */
export function meetBook(id: string, n: number, { title, author = '' }: { title: string; author?: string }) {
  const { chapters = [], sections = [] } = books.get(id) ?? {};
  const chapter = chapterOf(n);
  // Those before it count too: without them "Chapter 3, 2" would be "Chapter 3".
  const upTo = Array.from({ length: n % 100 }, (_, i) => chapter * 100 + i + 1);
  const missing = upTo.filter((one) => !sections.some((section) => section.n === one));
  const length = Math.max(chapter, chapters.length);
  books.set(id, {
    id,
    title: { hi: title, en: title },
    author: { hi: author, en: author },
    lang: 'und',
    chapters: Array.from({ length }, () => ({ title: '', words: 0 })),
    sections: [...sections, ...missing.map((n): Section => ({ n, from: [0, 0], words: 0, tellable: false }))],
    closed: true,
  });
}

/** `stage` is missing when nothing should be on it. */
export function meetSection(
  id: string,
  n: number,
  { stage, ...said }: Lines & Pick<BookOfTelling, 'stage'>,
): void {
  lines.set(`${id}/${n}`, { ...linesOf(id, n), ...said });
  if (stage) bringStage(id, n, stage);
}

/** What came with a telling. Nothing for a book on the shelf, which everyone has. */
export function meet({ story, part }: { story: string; part: number }, book?: BookOfTelling): void {
  if (!book) return;
  meetBook(story, part, book);
  meetSection(story, part, { question: book.question, stage: book.stage });
}

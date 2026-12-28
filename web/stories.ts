import { useEffect, useState } from 'preact/hooks';
import { type Book, type Chapter, chapterOf, sectionOf, sectionsIn } from '../shared/book.ts';
import { guestsAt, type Seen } from '../shared/guests.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Both, Cue, Guest, Lang, Part } from '../shared/story.ts';
import { isUpload } from '../shared/upload.ts';
import { keptIn } from './book/kept.ts';
import { ownBook, ownChapter, useOwnBooks } from './book/library.ts';
import { closedBook, type Lines, linesOf } from './book/met.ts';
import { loadStage } from './stage/files.ts';
import { words } from './words.ts';

/** The books on the shelf. Their titles and sections are in the app, and each text is fetched when it is opened. */

const books = import.meta.glob<Book>('../stories/*/book.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { import: 'default' });
const chapters = import.meta.glob<Chapter>('../stories/*/chapter-*.json', { import: 'default' });
const cues = import.meta.glob<Cue>('../stories/*/cue-*.json', { import: 'default' });

const guests = import.meta.glob<Guest[]>('../stories/*/guests.json', { eager: true, import: 'default' });
/** Who can be talked with at the end of this section. Undefined in a book of their own when nobody has looked yet. */
export function guestsOf(id: string, n: number): Seen[] | undefined {
  if (!isUpload(id)) return guestsAt(guests[`../stories/${id}/guests.json`] ?? [], n);
  const { guests: found } = keptIn(id);
  return found === 'never' ? [] : found?.[n];
}

/** How fast people read, slowly enough that nobody feels late. A guess. */
const WORDS_A_MINUTE = 130;
export const minutesFor = (count: number) => Math.max(1, Math.round(count / WORDS_A_MINUTE));

export const wordsIn = (book: Book) => book.chapters.reduce((sum, chapter) => sum + chapter.words, 0);

export const shortestFirst = (books: Book[]) => books.toSorted((a, b) => wordsIn(a) - wordsIn(b));

/** The shortest first. */
export const shelf: Book[] = shortestFirst(Object.values(books));

/** Everything that has a name here. Only a `closed` one can't be opened. */
export const bookOf = (id: string): Book | undefined =>
  books[`../stories/${id}/book.json`] ?? ownBook(id) ?? closedBook(id);

/** One that can be opened. Undefined while we look for it on this phone. */
export function useBook(id: string): Book | 'gone' | undefined {
  const own = useOwnBooks();
  if (!isUpload(id)) return bookOf(id) ?? 'gone';
  return own && (own.find((book) => book.id === id) ?? 'gone');
}

/** A chapter with what stands under its title. */
export type Text = Chapter & { credit?: Both };

/** Undefined when there is no such chapter. `lang` only matters for what we retold, which is in both languages. */
export async function loadText({ id }: Book, chapter: number, lang: Lang): Promise<Text | undefined> {
  if (isUpload(id)) return ownChapter(id, chapter);
  const part = parts[`../stories/${id}/part-${chapter}.json`];
  if (!part) return chapters[`../stories/${id}/chapter-${chapter}.json`]?.();
  // Together, so that no picture pushes the words around after someone has begun to read.
  const [text, { art }] = await Promise.all([part(), loadStage(id, chapter)]);
  return { ...chapterOfPart(text, art, lang), credit: text.credit };
}

/** The language in which we ask for a text that is read in `lang`: what we retold is there in two of them. */
export const textLang = (lang: string, own: Lang): Lang => (lang === 'hi' || lang === 'en' ? lang : own);

/** The chapters that were opened last and those beside them, so that a page can turn into the next one at once. */
const near = new Map<string, Text>();
const NEAR = 6;
const nameIn = ({ id }: Book, chapter: number, lang: Lang) => `${id}/${chapter}/${lang}`;

async function loadNear(book: Book, chapter: number, lang: Lang): Promise<Text | undefined> {
  const name = nameIn(book, chapter, lang);
  // The very same blocks, or a page that is just turning would be laid out again.
  const text = near.get(name) ?? (await loadText(book, chapter, lang));
  if (!text) return;
  near.delete(name);
  near.set(name, text);
  for (const oldest of [...near.keys()].slice(0, -NEAR)) near.delete(oldest);
  return text;
}

/** Fetches the chapters before and after this one. If that fails, they are fetched when they are opened. */
export async function loadBeside(book: Book, chapter: number, lang: Lang): Promise<void> {
  for (const beside of [chapter + 1, chapter - 1])
    if (book.chapters[beside - 1]) await loadNear(book, beside, lang).catch(() => undefined);
}

/** Undefined while it loads. 'gone' when there is no such chapter, 'offline' when it can't be fetched. */
export function useText(book: Book, chapter: number, lang: Lang): Text | 'gone' | 'offline' | undefined {
  const known = near.get(nameIn(book, chapter, lang));
  const [text, setText] = useState<Text | 'gone' | 'offline' | undefined>(known);
  useEffect(() => setText(known), [book, chapter]);
  useEffect(() => {
    let left = false;
    const show = (next: typeof text) => left || setText(next);
    loadNear(book, chapter, lang).then(
      (found) => show(found ?? 'gone'),
      () => show('offline'),
    );
    return () => {
      left = true;
    };
  }, [book, chapter, lang]);
  return text;
}

/** What is said around a telling of this section, for a screen that can do without it for a moment. */
export function useCue(id: string, n: number): Lines | undefined {
  const [cue, setCue] = useState<Cue>();
  useEffect(() => {
    let left = false;
    const load = parts[`../stories/${id}/part-${n}.json`] ?? cues[`../stories/${id}/cue-${n}.json`];
    load?.().then(
      (found) => left || setCue(found),
      () => undefined,
    );
    return () => {
      left = true;
      setCue(undefined);
    };
  }, [id, n]);
  return cue ?? linesOf(id, n);
}

/** '' for a story that is one chapter without a name. */
export function chapterName(book: Book, chapter: number, lang: Lang): string {
  if (!book.lang) return words[lang].part(chapter);
  const { title, hi } = book.chapters[chapter - 1] ?? {};
  return (lang === 'hi' && hi) || title || (book.chapters.length > 1 ? words[lang].chapter(chapter) : '');
}

/** "Part 1", in a whole book "Down the Rabbit-Hole, Part 2", and in a story without chapters "Part 2" again. */
export function sectionName(book: Book, n: number, lang: Lang): string {
  const chapter = chapterOf(n);
  const name = chapterName(book, chapter, lang);
  if (!book.lang) return name;
  if (!name) return words[lang].part(n % 100);
  return sectionsIn(book, chapter).length > 1 ? `${name}, ${words[lang].part(n % 100)}` : name;
}

/** The same for a telling, whose book may be newer than this copy of the app. */
export function partName(id: string, n: number, lang: Lang): string {
  const book = bookOf(id);
  return book ? sectionName(book, n, lang) : words[lang].part(chapterOf(n));
}

/** "बड़े भाई साहब, भाग 1" */
export function titleOf(id: string, n: number, lang: Lang): string {
  const book = bookOf(id);
  return book && sectionOf(book, n)
    ? `${(book.short ?? book.title)[lang]}, ${sectionName(book, n, lang)}`
    : '';
}

/** Someone can tell this section, because what that needs has been made. */
export const isTellable = (book: Book | undefined, n: number): boolean =>
  (book && sectionOf(book, n)?.tellable) ?? false;

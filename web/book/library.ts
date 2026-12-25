import type { Book, Chapter } from '../../shared/book.ts';
import { cutBook, sectionWords } from '../../shared/sections.ts';
import { newStore } from '../store.ts';

/** The books that someone brought themselves. They are kept on this phone, in its own small database. */

const BOOKS = 'books';
/** By "id/chapter". */
const CHAPTERS = 'chapters';

/** Undefined while we look. */
const own = newStore<Book[] | undefined>(undefined);
export const useOwnBooks = own.use;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let database: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  if (!database) {
    const request = indexedDB.open('bolbo', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(BOOKS, { keyPath: 'id' });
      request.result.createObjectStore(CHAPTERS);
    };
    database = done(request);
  }
  return database;
}

/** Everything in it is saved, or nothing. */
async function write(work: (books: IDBObjectStore, chapters: IDBObjectStore) => void): Promise<void> {
  const change = (await open()).transaction([BOOKS, CHAPTERS], 'readwrite');
  const saved = new Promise<void>((resolve, reject) => {
    change.oncomplete = () => resolve();
    change.onabort = () => reject(change.error);
  });
  work(change.objectStore(BOOKS), change.objectStore(CHAPTERS));
  await saved;
}

/** The newest first. A phone that refuses to keep anything has none. */
async function look(): Promise<void> {
  try {
    const books: (Book & { at: number })[] = await done(
      (await open()).transaction(BOOKS).objectStore(BOOKS).getAll(),
    );
    own.set(books.sort((a, b) => b.at - a.at));
  } catch (error) {
    console.warn(error);
    own.set([]);
  }
}
void look();

/** Opens an EPUB and puts it on the shelf. Throws a `BookError` when it can't be read. Gives its id. */
export async function addBook(file: File): Promise<string> {
  const { readEpub } = await import('./epub.ts');
  const opened = await readEpub(file);
  const texts: Chapter[] = opened.chapters.map(({ blocks }) => ({ blocks }));
  const words = opened.chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  const title = opened.title || file.name.replace(/\.epub$/i, '');
  const book: Book = {
    id: `u_${crypto.randomUUID().replaceAll('-', '')}`,
    title: { hi: title, en: title },
    author: { hi: opened.author, en: opened.author },
    lang: opened.lang,
    chapters: opened.chapters.map(({ title, words }) => ({ title, words })),
    sections: cutBook(texts, sectionWords(words)).sections,
  };
  await write((books, chapters) => {
    books.put({ ...book, at: Date.now() });
    for (const [i, text] of texts.entries()) chapters.put(text, `${book.id}/${i + 1}`);
  });
  await look();
  return book.id;
}

export async function ownChapter(id: string, chapter: number): Promise<Chapter | undefined> {
  return done((await open()).transaction(CHAPTERS).objectStore(CHAPTERS).get(`${id}/${chapter}`));
}

export async function removeBook(id: string): Promise<void> {
  await write((books, chapters) => {
    books.delete(id);
    chapters.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`));
  });
  await look();
}

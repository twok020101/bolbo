import type { Book, Chapter } from '../../shared/book.ts';
import { cutBook, sectionWords } from '../../shared/sections.ts';
import { newStore } from '../store.ts';
import type { OpenedBook } from './epub.ts';

/** The books that someone brought themselves. They are kept on this phone, in its own small database. */

type Saved = Book & {
  /** When they brought it. */
  at: number;
  /** The sections that turned out to be only for reading, or all of them. */
  readOnly?: number[] | 'all';
};

const BOOKS = 'books';
/** By "id/chapter". */
const CHAPTERS = 'chapters';

/** Undefined while we look. */
const own = newStore<Book[] | undefined>(undefined);
export const useOwnBooks = own.use;
/** The same, for someone who can't wait. */
export const ownBook = (id: string): Book | undefined => own.get()?.find((book) => book.id === id);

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

/** An iPhone may close the database while the app is in the background, and says so only when it is used again. */
async function begin(names: string | string[], mode?: IDBTransactionMode): Promise<IDBTransaction> {
  try {
    return (await open()).transaction(names, mode);
  } catch {
    database = undefined;
    return (await open()).transaction(names, mode);
  }
}

/** Everything in it is saved, or nothing. */
async function write(work: (books: IDBObjectStore, chapters: IDBObjectStore) => void): Promise<void> {
  const change = await begin([BOOKS, CHAPTERS], 'readwrite');
  const saved = new Promise<void>((resolve, reject) => {
    change.oncomplete = () => resolve();
    change.onabort = () => reject(change.error);
  });
  work(change.objectStore(BOOKS), change.objectStore(CHAPTERS));
  await saved;
}

/** Fewer words than this are a title page or a dedication: nothing to tell. */
const FEW = 30;

/** Every other section can be told, until our server finds that it is only for reading. */
const withTurns = ({ readOnly = [], ...book }: Saved): Book => ({
  ...book,
  sections: book.sections.map((section) => ({
    ...section,
    tellable: section.words >= FEW && readOnly !== 'all' && !readOnly.includes(section.n),
  })),
});

/** The newest first. A phone that refuses to keep anything has none. */
async function look(): Promise<void> {
  try {
    const books: Saved[] = await done((await begin(BOOKS)).objectStore(BOOKS).getAll());
    own.set(books.sort((a, b) => b.at - a.at).map(withTurns));
  } catch (error) {
    console.warn(error);
    own.set([]);
  }
}
const looked = look();

export async function ownBooks(): Promise<Book[]> {
  await looked;
  return own.get() ?? [];
}

/** "the_time_machine.epub" is "the time machine". A Mac takes the letters of a file's name apart. */
const nameOf = (file: File) =>
  file.name
    .normalize('NFC')
    .replace(/\.epub$/i, '')
    .replace(/[_+\s]+/g, ' ')
    .trim();

/** Opens an EPUB and puts it on the shelf. Throws a `BookError` when it can't be read. */
export async function addBook(file: File): Promise<Book> {
  const { readEpub } = await import('./epub.ts');
  const opened = await readEpub(file);
  return putOnShelf({ ...opened, title: opened.title || nameOf(file) });
}

export async function putOnShelf(opened: OpenedBook): Promise<Book> {
  const texts: Chapter[] = opened.chapters.map(({ blocks }) => ({ blocks }));
  const words = opened.chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  const { title } = opened;
  const book: Saved = {
    id: `u_${crypto.randomUUID().replaceAll('-', '')}`,
    title: { hi: title, en: title },
    author: { hi: opened.author, en: opened.author },
    lang: opened.lang,
    chapters: opened.chapters.map(({ title, words }) => ({ title, words })),
    sections: cutBook(texts, sectionWords(words)).sections,
    at: Date.now(),
  };
  await write((books, chapters) => {
    books.put(book);
    for (const [i, text] of texts.entries()) chapters.put(text, `${book.id}/${i + 1}`);
  });
  await look();
  return book;
}

export async function ownChapter(id: string, chapter: number): Promise<Chapter | undefined> {
  return done((await begin(CHAPTERS)).objectStore(CHAPTERS).get(`${id}/${chapter}`));
}

/** From now on nobody is asked to tell this section, or `all` of the book. */
export async function keepForReading(id: string, what: number | 'all'): Promise<void> {
  const book: Saved | undefined = await done((await begin(BOOKS)).objectStore(BOOKS).get(id));
  if (!book) return;
  const { readOnly = [] } = book;
  const next = what === 'all' || readOnly === 'all' ? 'all' : [...readOnly, what];
  await write((books) => books.put({ ...book, readOnly: next }));
  await look();
}

export async function removeBook(id: string): Promise<void> {
  await write((books, chapters) => {
    books.delete(id);
    chapters.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`));
  });
  await look();
}

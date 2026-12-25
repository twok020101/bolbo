import { type Book, compareSpots, type Spot, sectionAt } from '../../shared/book.ts';
import { newStore } from '../store.ts';

/** What this phone keeps of each book that someone reads: how far they are, their marks and their folded pages. */

/** A marked sentence, or the first one on a folded page. */
export type Mark = {
  chapter: number;
  at: Spot;
  /** The language the page was in. What we retold has other sentences in each. */
  lang: string;
  /** How it begins, for the list. */
  t: string;
};

export type Kept = {
  /** The section they are in, and where. Missing when they have only marked something. */
  n?: number;
  at?: Spot;
  /** The language they read it in. Missing until they choose one. */
  lang?: string;
  marks: Mark[];
  folds: Mark[];
};

/** Longer is not needed to know a sentence again. */
export const MARK_LETTERS = 90;

const nameOf = (id: string) => `bolbo-book-${id}`;
const stores = new Map<string, ReturnType<typeof newStore<Kept>>>();

function storeOf(id: string) {
  let store = stores.get(id);
  if (!store) {
    const saved = localStorage.getItem(nameOf(id));
    store = newStore<Kept>(saved ? JSON.parse(saved) : { marks: [], folds: [] });
    stores.set(id, store);
  }
  return store;
}

export const useKept = (id: string): Kept => storeOf(id).use();
export const keptIn = (id: string): Kept => storeOf(id).get();

export function keep(id: string, change: Partial<Kept>): void {
  const store = storeOf(id);
  const next = { ...store.get(), ...change };
  localStorage.setItem(nameOf(id), JSON.stringify(next));
  store.set(next);
}

export function forgetBook(id: string): void {
  localStorage.removeItem(nameOf(id));
  stores.delete(id);
  if (lastBook() === id) localStorage.removeItem(LAST);
}

const isSame = (a: Mark, b: Mark) =>
  a.chapter === b.chapter && a.lang === b.lang && compareSpots(a.at, b.at) === 0;

/** In the order they stand in the book. */
export const withMarks = (marks: Mark[], added: Mark[]): Mark[] =>
  [...marks.filter((mark) => !added.some((other) => isSame(mark, other))), ...added].sort(
    (a, b) => a.chapter - b.chapter || compareSpots(a.at, b.at),
  );

export const withoutMarks = (marks: Mark[], gone: Mark[]): Mark[] =>
  marks.filter((mark) => !gone.some((other) => isSame(mark, other)));

/** What they marked in a section, for when they tell it. */
export const marksIn = (book: Book, n: number): Mark[] =>
  keptIn(book.id).marks.filter(({ chapter, at }) => sectionAt(book, chapter, at)?.n === n);

const LAST = 'bolbo-reading';

/** The book that is open, or was last. */
export const lastBook = (): string | null => localStorage.getItem(LAST);

/** They turned a page. Without `at` they go on where the section starts. */
export function keepPlace(id: string, n: number, at?: Spot): void {
  localStorage.setItem(LAST, id);
  keep(id, { n, at });
}

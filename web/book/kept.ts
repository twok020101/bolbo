import { type Book, compareSpots, type Point, type Spot, sectionAt } from '../../shared/book.ts';
import type { Seen } from '../../shared/guests.ts';
import { newStore } from '../store.ts';
import type { Again, Learnt } from './again.ts';
import { dayOf } from './day.ts';
import { type Stretch, touches, wholeSentences } from './taken.ts';

/** What this phone keeps of each book that someone reads: how far they are, their highlights and their bookmarks. */

/** The cloths of the lamp have the same names. The first one is what a highlight has until someone chooses. */
export const COLOURS = ['haldi', 'guava', 'parrot', 'monsoon'] as const;
export type Colour = (typeof COLOURS)[number];

/** A highlight, or the first sentence of a page with a bookmark. */
export type Mark = {
  chapter: number;
  /** The sentence it begins in. */
  at: Spot;
  /** Where it begins in that sentence, and where it ends. Without them it is the whole sentence. */
  letter?: number;
  to?: Point;
  colour?: Colour;
  /** The language the page was in. What we retold has other sentences in each. */
  lang: string;
  /** How it begins, for the list. */
  t: string;
};

export type Kept = {
  /** The section they are in, and where. Missing when they have only marked something. */
  n?: number;
  at?: Spot;
  /** The day they last turned a page, as in `dayOf`. */
  day?: number;
  /** The language they read it in. Missing until they choose one. */
  lang?: string;
  /** Only for a book of their own: they said yes to sending it, and how much of it our server has. */
  sent?: 'some' | 'all';
  /** Only for a book of their own: who can be talked with after each section. `never`: nobody in all of it. */
  guests?: Record<number, Seen[]> | 'never';
  marks: Mark[];
  folds: Mark[];
  /** The words whose meaning they read, and the sections whose end they saw: when each of them comes back. */
  learnt?: Learnt[];
  ends?: Record<number, Again | null>;
};

/** Longer is not needed to know a sentence again. */
export const MARK_LETTERS = 90;

const nameOf = (id: string) => `bolbo-book-${id}`;
const NOTHING: Kept = { marks: [], folds: [] };
/** With what it was when it was last read or saved here, as text. */
const stores = new Map<string, { store: ReturnType<typeof newStore<Kept>>; saved: string | null }>();

/** The same book may be open in another tab, so this looks at what is saved now. */
function storeOf(id: string) {
  const saved = localStorage.getItem(nameOf(id));
  const known = stores.get(id);
  if (known?.saved === saved) return known.store;
  const kept: Kept = saved ? JSON.parse(saved) : NOTHING;
  const store = known?.store ?? newStore(kept);
  stores.set(id, { store, saved });
  if (known) store.set(kept);
  return store;
}

export const useKept = (id: string): Kept => (stores.get(id)?.store ?? storeOf(id)).use();
export const keptIn = (id: string): Kept => storeOf(id).get();

export function keep(id: string, change: Partial<Kept>): void {
  const store = storeOf(id);
  const next = { ...store.get(), ...change };
  const text = JSON.stringify(next);
  if (save(nameOf(id), text)) stores.set(id, { store, saved: text });
  store.set(next);
}

/** False when the phone is full. Then it is remembered until the app is closed. */
function save(name: string, text: string): boolean {
  try {
    localStorage.setItem(name, text);
    return true;
  } catch {
    return false;
  }
}

export function forgetBook(id: string): void {
  localStorage.removeItem(nameOf(id));
  stores.delete(id);
  if (lastBook() === id) localStorage.removeItem(LAST);
}

/** Where it stands on a page in `lang`. In a translation the letters are others, but the sentences are the same. */
export function stretchOf({ at, letter = 0, to, lang }: Mark, page: string = lang): Stretch {
  const stretch: Stretch = { from: [...at, letter], to: to ?? [...at, Number.MAX_SAFE_INTEGER] };
  return page === lang ? stretch : wholeSentences(stretch);
}

const isSame = (a: Mark, b: Mark) =>
  a.chapter === b.chapter && a.lang === b.lang && a.letter === b.letter && compareSpots(a.at, b.at) === 0;

/** In the order they stand in the book. A new one takes the place of those that it touches. */
export const withMark = (marks: Mark[], added: Mark): Mark[] =>
  [
    ...marks.filter(
      (mark) =>
        mark.chapter !== added.chapter ||
        mark.lang !== added.lang ||
        !touches(stretchOf(mark), stretchOf(added)),
    ),
    added,
  ].sort((a, b) => a.chapter - b.chapter || compareSpots(a.at, b.at) || (a.letter ?? 0) - (b.letter ?? 0));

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
  save(LAST, id);
  keep(id, { n, at, day: dayOf() });
}

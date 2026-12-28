/** A book on the shelf, and how its text is cut into blocks, sentences and sections. */

import type { Both } from './story.ts';

/** book.json */
export type Book = {
  id: string;
  title: Both;
  /** For where a long title is in the way, such as on a video. */
  short?: Both;
  author: Both;
  /** The language of the writer's own words. Missing when we have retold it, in Hindi and in English. */
  lang?: string;
  /** Where the whole text comes from. Missing when someone brought their own book. */
  original?: { url: string; label: Both };
  /** Every chapter is a story of its own. */
  tales?: true;
  /** Numbered from 1. */
  chapters: ChapterInfo[];
  /** In the order they are read. */
  sections: Section[];
  /** Someone else's, or not on this phone: only its name is known, from a video, and nobody here can open it. */
  closed?: true;
};

/**
 * Without a `title` it goes by its number. `hi` is what it is called in Hindi, where the book is in another language.
 * `teller` is who says “I” in it, where that is someone in the story.
 */
export type ChapterInfo = { title: string; hi?: string; teller?: string; words: number };

/**
 * What is read before it is someone's turn to tell. `n` is in addresses, and in the database as `part`. In a book it is
 * the chapter × 100, and then 1, 2, 3 inside that chapter. What we retold has one section in each chapter: 1, 2, 3.
 */
export type Section = {
  n: number;
  /** Where it starts in its chapter. It ends where the next one starts. */
  from: Spot;
  words: number;
  /** It has what a telling needs. The others can only be read. */
  tellable: boolean;
};

/** The number of the block in a chapter, and of the sentence in that block. Both from 0. */
export type Spot = [block: number, sentence: number];

/** A letter in a chapter: its block, its sentence in that block, and its place in that sentence. */
export type Point = [block: number, sentence: number, letter: number];

export type Block = {
  /**
   * A paragraph, a small heading, a quotation, a verse, a pause between two scenes, or a picture we don't show.
   * 'last' is the line that something we retold stops on, set large.
   */
  k: 'p' | 'h2' | 'h3' | 'quote' | 'verse' | 'gap' | 'pic' | 'last';
  /** Plain text in NFC. In a verse, each line ends with a line break. */
  t: string;
  /** Where each sentence starts in `t`. Missing when there is only one. */
  s?: number[];
  /** In italics: from and to, in `t`. */
  em?: [from: number, to: number][];
  /**
   * Who says each piece of speech in it, in order, for a voice that reads aloud. '' for someone who has no voice of their
   * own in this book. `scripts/who-speaks.ts` writes it.
   */
  who?: string[];
  /** Harder words, and an easier one for each. */
  words?: [from: number, to: number, meaning: string][];
  /** What the writer put at the foot of the page: the mark, and the text. */
  notes?: [mark: string, text: string][];
  /** A picture beside the paragraph, by its name in the story's pictures/. */
  art?: string;
};

/** chapter-N.json */
export type Chapter = { blocks: Block[] };

/** A chapter in another language: the sentences of each block. */
export type Translated = string[][];

export const chapterOf = (n: number): number => (n < 100 ? n : Math.floor(n / 100));

export const sectionOf = (book: Book, n: number): Section | undefined =>
  book.sections.find((section) => section.n === n);

/** Undefined at the end of the book, in a closed one, and when there is no section `n`. */
export function nextSection(book: Book, n: number): Section | undefined {
  const here = book.closed ? undefined : sectionOf(book, n);
  return here && book.sections[book.sections.indexOf(here) + 1];
}

/** How the story goes on for someone who heard section `n`. Undefined at its end, also where a book has another one next. */
export function goesOn(book: Book, n: number): Section | undefined {
  const next = nextSection(book, n);
  return next && isSameStory(book, n, next.n) ? next : undefined;
}

/** Where the story that section `n` is in begins. */
export const storyStart = (book: Book, n: number): Section | undefined =>
  book.sections.find((section) => isSameStory(book, n, section.n));

/** What there is of the story that section `n` is in until there, with that section itself. */
export const storyUntil = (book: Book, n: number): Section[] =>
  book.sections.filter((section) => section.n <= n && isSameStory(book, n, section.n));

const isSameStory = ({ tales }: Pick<Book, 'tales'>, a: number, b: number): boolean =>
  !tales || chapterOf(a) === chapterOf(b);

export function sectionBefore(book: Book, n: number): Section | undefined {
  const here = sectionOf(book, n);
  return here && book.sections[book.sections.indexOf(here) - 1];
}

/** The longest row of told sections of one story that follow each other. Empty when there are no two: that makes no film. */
export function filmOf(book: Pick<Book, 'sections' | 'tales'>, told: number[]): number[] {
  let best: number[] = [];
  let row: number[] = [];
  for (const { n } of book.sections) {
    if (!isSameStory(book, row.at(-1) ?? n, n)) row = [];
    row = told.includes(n) ? [...row, n] : [];
    if (row.length > best.length) best = row;
  }
  return best.length > 1 ? best : [];
}

export const isLast = (book: Book, n: number): boolean => book.sections.at(-1)?.n === n;

export const sectionsIn = (book: Pick<Book, 'sections'>, chapter: number): Section[] =>
  book.sections.filter(({ n }) => chapterOf(n) === chapter);

/** Below 0 when `a` comes first. */
export const compareSpots = (a: Spot, b: Spot): number => a[0] - b[0] || a[1] - b[1];

export const comparePoints = (a: Point, b: Point): number =>
  compareSpots([a[0], a[1]], [b[0], b[1]]) || a[2] - b[2];

/** The section that this place in a chapter belongs to. */
export const sectionAt = (book: Book, chapter: number, spot: Spot): Section | undefined =>
  sectionsIn(book, chapter).findLast(({ from }) => compareSpots(from, spot) <= 0);

/** The sentences of a block, each with the spaces after it. */
export const sentencesOf = ({ t, s = [0] }: Block): string[] => s.map((from, i) => t.slice(from, s[i + 1]));

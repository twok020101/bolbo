import type { Block, Chapter, ChapterInfo } from '../../shared/book.ts';
import { countWords, sentenceStarts } from '../../shared/sentences.ts';
import { takeNotes } from './notes.ts';
import type { Draft, Pages } from './page.ts';
import { bare, calm, isAboutTheBook, isPart, nameIn, numberIn } from './titles.ts';

/** Where a chapter starts, as the book's own list of contents says or as we found it. `isFront`: before all of them. */
export type Start = { at: number; title: string; isFront?: boolean };
type Piece = { title: string; blocks: Draft[]; words: number; part?: string };

/** Fewer words than this are no chapter: a title page, "PART I", "THE END". */
const SHORT = 40;
/** What stands before the first chapter in the list is the title page and the copyright, unless it is longer. */
const FRONT = 400;
/** More than this is too long for one chapter, so we cut it into pieces of about USUAL words. */
const LONG = 12_000;
const USUAL = 5000;
/** In letters. */
const LONGEST_TITLE = 120;
/** With fewer entries than this, a list of contents says nothing. */
const FEWEST = 3;

export function chaptersOf(
  pages: Pages,
  listed: Start[],
  book: { title: string; lang: string },
): (ChapterInfo & Chapter)[] {
  const starts = withoutInner(findStarts(pages, listed), pages.blocks, book.title);
  const taken = takeNotes(pages, new Set(starts.map(({ at }) => at)));
  const pieces = starts.flatMap(({ at, title, isFront }, i): Piece[] => {
    const blocks = pages.blocks.slice(at, starts[i + 1]?.at).filter((_, j) => !taken.has(at + j));
    const piece = pieceOf(title, blocks, book.title);
    return isFront && piece.words < FRONT ? [] : [piece];
  });
  return gather(pieces, book.title)
    .flatMap(shortened)
    .map((piece, i) => ({
      title: titleOf(piece, i + 1),
      words: piece.words,
      blocks: piece.blocks.map((block) => finished(block, book.lang)),
    }));
}

/** The list of contents, or else the commonest kind of heading and any above it, or else the files. */
function findStarts({ blocks, places }: Pages, listed: Start[]): Start[] {
  const starts = new Map<number, string>();
  for (const { at, title } of listed) if (!starts.has(at)) starts.set(at, title);
  if (starts.size < FEWEST) {
    const count = (level: number) => blocks.filter((block) => block.level === level).length;
    const commonest = [1, 2, 3].reduce((most, level) => (count(level) > count(most) ? level : most));
    if (count(commonest) >= FEWEST) {
      for (const [at, { level, t }] of blocks.entries()) if (level && level <= commonest) starts.set(at, t);
    } else for (const [place, [at]] of places) if (place.endsWith('#') && !starts.has(at)) starts.set(at, '');
  }
  const found: Start[] = [...starts].map(([at, title]) => ({ at, title })).sort((a, b) => a.at - b.at);
  return starts.has(0) ? found : [{ at: 0, title: '', isFront: true }, ...found];
}

/**
 * Some lists also name what is inside a chapter: under "A Scandal in Bohemia" stand "I.", "II." and "III." They stay
 * small headings, unless what holds them is "PART I", or too long for one chapter.
 */
function withoutInner(starts: Start[], blocks: Draft[], bookTitle: string): Start[] {
  const levels = starts.map(({ at }) => blocks.slice(at, at + 3).find((block) => block.level)?.level ?? 0);
  const isAlone = [0, 1, 2, 3, 4, 5, 6].map((level) => levels.filter((other) => other === level).length < 2);
  let holder = 0;
  return starts.filter(({ at, title }, i) => {
    const level = levels[i] ?? 0;
    if (holder && level > holder) return false;
    const next = levels.findIndex((other, j) => j > i && other <= level);
    const to = next < 0 ? blocks.length : starts[next]?.at;
    const holds =
      level > 0 &&
      !isAlone[level] &&
      !isPart(title) &&
      !isAboutTheBook(title) &&
      bare(title) !== bare(bookTitle) &&
      wordsIn(blocks.slice(at, to)) <= LONG;
    holder = holds ? level : 0;
    return true;
  });
}

const wordsIn = (blocks: Draft[]) => blocks.reduce((sum, { t }) => sum + countWords(t), 0);
const isUnseen = ({ k }: Draft) => k === 'gap' || k === 'pic';
/** The app says this itself. */
const isTheEnd = ({ t }: Draft) => /^(the end|finis|समाप्त)\W*$/i.test(t);

/** Without the gaps and pictures around the text. */
function trimmed(blocks: Draft[]): Draft[] {
  const from = blocks.findIndex((block) => !isUnseen(block));
  const to = blocks.findLastIndex((block) => !isUnseen(block) && !isTheEnd(block));
  return from < 0 ? [] : blocks.slice(from, to + 1);
}

/** Takes the title out of the text, because the app shows it above. */
function pieceOf(listed: string, all: Draft[], bookTitle: string): Piece {
  const blocks = trimmed(all);
  const heading = () => (blocks[0]?.level ? blocks[0].t : undefined);

  let title = bare(listed) === bare(bookTitle) ? '' : listed;
  if (heading() !== undefined && (!title || bare(title) === bare(heading() ?? ''))) {
    title = heading() ?? '';
    blocks.shift();
  } else {
    // "CHAPTER I" and "Down the Rabbit-Hole" may be two headings.
    let left = bare(nameIn(title));
    for (let part = heading(); part !== undefined; part = heading()) {
      const name = bare(nameIn(part));
      if (!left.startsWith(name)) break;
      blocks.shift();
      left = left.slice(name.length);
      if (!left) break;
    }
  }
  // Or only the number is in the list.
  const name = heading();
  if (!nameIn(title) && name && nameIn(name)) {
    title = `${title}. ${name}`;
    blocks.shift();
  }
  const numbered = withNumbers(trimmed(blocks));
  return { title, blocks: numbered, words: wordsIn(numbered) };
}

/**
 * A number in a paragraph of its own divides a story, as "( २ )" does in Premchand's, and becomes a small heading. If
 * one of them is missing it is only a gap. When the first in a chapter is above 2, they are numbers of printed pages.
 */
function withNumbers(blocks: Draft[]): Draft[] {
  const numbers = blocks.flatMap(({ k, t }) => (k === 'p' ? (numberIn(t) ?? []) : []));
  const [first = 0] = numbers;
  const inOrder = numbers.every((n, i) => n === first + i);
  return blocks.flatMap((block): Draft[] => {
    if (block.k !== 'p' || numberIn(block.t) === undefined) return [block];
    if (first > 2) return [];
    if (!inOrder) return [{ ...block, k: 'gap', t: '' }];
    return [{ ...block, k: 'h3', level: 3, t: block.t.replace(/[^\p{L}\p{N}]/gu, '') }];
  });
}

/** Leaves out what isn't the book, and joins what is too short to its neighbour. */
function gather(pieces: Piece[], bookTitle: string): Piece[] {
  const chapters: Piece[] = [];
  /** "PART I", waiting for its first chapter. */
  let waiting: Piece | undefined;
  for (const piece of pieces) {
    const last = chapters.at(-1);
    const { title, blocks, words } = piece;
    if (isAboutTheBook(title)) {
      // What stands before the contents is the title page.
      if (!last) waiting = undefined;
    } else if (words >= SHORT) {
      chapters.push(waiting ? joined(waiting, piece) : piece);
      waiting = undefined;
    } else if (isPart(title) || blocks.every((block) => block.level || isUnseen(block))) {
      if (bare(title) !== bare(bookTitle)) waiting = waiting ? joined(waiting, piece) : piece;
    } else if (last) {
      const heading: Draft[] = title ? [{ t: title, em: [], links: [], k: 'h3', level: 3 }] : [];
      last.blocks.push(...heading, ...blocks);
      last.words = wordsIn(last.blocks);
    }
  }
  return chapters;
}

const joined = (part: Piece, chapter: Piece): Piece => ({
  title: chapter.title,
  part: [part.part, part.title].filter(Boolean).join(' · '),
  blocks: [...part.blocks, ...chapter.blocks],
  words: part.words + chapter.words,
});

/** Cuts a book that has no chapters, or one endless chapter, into equal pieces. A cut looks for a heading or a gap. */
function shortened(piece: Piece): Piece[] {
  if (piece.words <= LONG) return [piece];
  const count = Math.round(piece.words / USUAL);
  /** How many words stand before each block. */
  const before = [0];
  for (const { t } of piece.blocks) before.push((before.at(-1) ?? 0) + countWords(t));
  const cuts = [0];
  for (let i = 1; i < count; i++) {
    const wanted = (i * piece.words) / count;
    const cost = (at: number) => {
      const { level, k } = piece.blocks[at] ?? {};
      return Math.abs((before[at] ?? 0) - wanted) - (level ? USUAL / 4 : k === 'gap' ? USUAL / 8 : 0);
    };
    let best = (cuts.at(-1) ?? 0) + 1;
    for (let at = best; at < piece.blocks.length; at++) if (cost(at) < cost(best)) best = at;
    cuts.push(best);
  }
  return cuts
    .map((from, i): Piece => {
      const next = pieceOf('', piece.blocks.slice(from, cuts[i + 1]), '');
      if (i === 0) return { ...next, part: piece.part, title: piece.title };
      return { ...next, title: next.title || (piece.title && `${piece.title} (${i + 1})`) };
    })
    .filter(({ words }) => words > 0);
}

/** Empty when the number says it all. */
function titleOf({ title, part }: Piece, n: number): string {
  const name =
    nameIn(title) || (part || numberIn(title.replace(/^[\p{L}\p{M}]+\s+/u, '')) !== n ? title : '');
  return [part, name]
    .filter(Boolean)
    .map((each) => calm(each ?? ''))
    .join(' · ')
    .slice(0, LONGEST_TITLE);
}

function finished({ k, t, em, notes }: Draft, lang: string): Block {
  const starts = k.startsWith('h') ? [] : sentenceStarts(t, lang);
  return {
    k,
    t,
    ...(starts.length > 1 && { s: starts }),
    ...(em.length > 0 && { em }),
    ...(notes && { notes }),
  };
}

import { type Block, compareSpots, type Spot, sentencesOf } from '../../shared/book.ts';

/**
 * Finds the places in a book that a question is about. No services and no files, so a script can do the same. Whatever
 * stands after the page where the reader is never gets here.
 */

/** One sentence, and where it stands. */
export type Line = { chapter: number; at: Spot; text: string };
/** A few paragraphs that belong together. */
export type Passage = Line[];

/** In letters. A passage ends with the paragraph that makes it this long. */
const LONG_ENOUGH = 600;
/** So many are found by what they mean, and so many by a word of the question. */
const [BY_MEANING, BY_WORDS] = [12, 6];
/** The same for what comes later, where an answer may have been taken from. */
const [LATER_BY_MEANING, LATER_BY_WORDS] = [5, 3];
/** Of all that is read, in letters. With less there is nothing to look for: all of it is given. */
const SHORT = 12_000;

export const lettersOf = (passages: Passage[]): number =>
  passages.flat().reduce((sum, { text }) => sum + text.length, 0);

/** The same for everyone who reads this chapter, because each passage is weighed only once. */
export function passagesOf(chapter: number, blocks: Block[]): Passage[] {
  const passages: Passage[] = [[]];
  for (const [i, block] of blocks.entries()) {
    const lines = sentencesOf(block)
      .map((text, j): Line => ({ chapter, at: [i, j], text: text.replace(/\s+/g, ' ').trim() }))
      .filter(({ text }) => /\p{L}/u.test(text));
    if (lettersOf(passages.slice(-1)) >= LONG_ENOUGH) passages.push([]);
    passages.at(-1)?.push(...lines);
  }
  return passages.filter((passage) => passage.length > 0);
}

/** Only what stands before `at` in this chapter. A passage without any of it stays in its place, empty. */
export const before = (passages: Passage[], chapter: number, at: Spot): Passage[] =>
  passages.map((passage) =>
    passage.filter(
      (line) => line.chapter < chapter || (line.chapter === chapter && compareSpots(line.at, at) < 0),
    ),
  );

/** Only what stands from `at` on. It is never shown: it tells whether an answer gives something away. */
export const after = (passages: Passage[], chapter: number, at: Spot): Passage[] =>
  passages.map((passage) =>
    passage.filter(
      (line) => line.chapter > chapter || (line.chapter === chapter && compareSpots(line.at, at) >= 0),
    ),
  );

/* A vector has 768 numbers between -1 and 1, most of them near 0. One byte for each is enough to compare them. */

const STEPS = 127;

export function packed(vectors: number[][]): Int8Array {
  const size = vectors[0]?.length ?? 0;
  const bytes = new Int8Array(vectors.length * size);
  for (const [i, vector] of vectors.entries()) {
    const most = Math.max(...vector.map(Math.abs)) || 1;
    for (const [j, value] of vector.entries()) bytes[i * size + j] = Math.round((value / most) * STEPS);
  }
  return bytes;
}

/** How near each of them is to what was asked, from -1 to 1. */
export function nearness(all: Int8Array, asked: number[]): number[] {
  const size = asked.length;
  return Array.from({ length: Math.floor(all.length / size) }, (_, i) => {
    const vector = all.subarray(i * size, (i + 1) * size);
    let [dot, long, longAsked] = [0, 0, 0];
    for (const [j, value] of asked.entries()) {
      const other = vector[j] ?? 0;
      dot += value * other;
      long += other * other;
      longAsked += value * value;
    }
    return dot / (Math.sqrt(long * longAsked) || 1);
  });
}

const wordsIn = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [];

/** The higher, the rarer the words that it shares with the question. */
function shared(passages: Passage[], asked: string): number[] {
  const inEach = passages.map((passage) => new Set(passage.flatMap(({ text }) => wordsIn(text))));
  const weights = [...new Set(wordsIn(asked))].map((word) => {
    const found = inEach.filter((words) => words.has(word)).length;
    return { word, weight: found ? Math.log((passages.length + 1) / found) : 0 };
  });
  return inEach.map((words) =>
    weights.reduce((sum, { word, weight }) => sum + (words.has(word) ? weight : 0), 0),
  );
}

const best = (scores: number[], count: number): number[] =>
  scores
    .map((score, i) => ({ score, i }))
    .filter(({ score }) => score > 0)
    .toSorted((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, count)
    .map(({ i }) => i);

/**
 * The passages that a question is about, in the order of the book. `near` has the nearness of each, or nothing where it
 * isn't known. A name is found by its letters. The first place that has it says who that is, and the last one where the
 * story stands now.
 */
export function placesFor(passages: Passage[], near: (number | undefined)[], asked: string): Passage[] {
  const read = passages.filter((passage) => passage.length > 0);
  if (lettersOf(read) <= SHORT) return read;
  const has = passages.map((passage) => passage.length > 0);
  const words = shared(passages, asked);
  const rarest = Math.max(...words);
  const chosen = new Set([
    ...best(
      near.map((score, i) => (has[i] ? (score ?? 0) : 0)),
      BY_MEANING,
    ),
    ...best(words, BY_WORDS),
    ...(rarest > 0 ? [words.findIndex((score) => score >= rarest / 2)] : []),
    has.lastIndexOf(true),
  ]);
  return passages.filter((_, i) => has[i] && chosen.has(i));
}

/** The passages of what comes later that an answer could have been taken from, in the order of the book. */
export function placesLater(passages: Passage[], near: (number | undefined)[], says: string): Passage[] {
  const has = passages.map((passage) => passage.length > 0);
  const chosen = new Set([
    ...best(
      near.map((score, i) => (has[i] ? (score ?? 0) : 0)),
      LATER_BY_MEANING,
    ),
    ...best(shared(passages, says), LATER_BY_WORDS),
  ]);
  return passages.filter((_, i) => chosen.has(i));
}

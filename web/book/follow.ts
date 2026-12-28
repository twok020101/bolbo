/**
 * Someone reads aloud, and Saaras writes down what it hears. This finds the word of the page that they have come to. They
 * may say a word twice, leave some out, go back to where the sentence began, or say something else in between.
 */

/** So many of the last letters that were heard are compared. More would hold on to a place that they have left. */
const TAIL = 36;
/** It is looked for so many words before and after the place where they were. */
const [BACK, ON] = [30, 60];
/** What it costs to begin somewhere else than where they were, for each word, in letters. */
const FAR = 0.12;
/** Of the letters that were heard, so many may be wrong. */
const WRONG = 0.45;
/** To jump over more words than this, more of them have to be right, and there have to be enough. */
const [JUMP, SURE, ENOUGH] = [5, 0.25, 14];
/** They have said a word when so much of it was heard. */
const SAID = 0.6;

/** Saaras writes some sounds in another way than the book does: क़ and क, or a dot for a half moon with a dot. */
export const lettersOf = (text: string): string[] => [
  ...text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f\u093c\u09bc\u0a3c\u0abc\u0b3c]/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, ''),
];

export type Follower = {
  /** What was heard of this stretch of talking so far. Returns the number of the word that comes next. */
  hear: (text: string) => number;
  /** They were silent for a moment, and what they say from now on is a new stretch. */
  rest: () => void;
};

/** `words` is the text that they read, and `first` the number of the word they begin with. */
export function newFollower(words: string[], first = 0): Follower {
  const spelled = words.map(lettersOf);
  let next = first;
  /** Where they were when this stretch began. */
  let began = first;

  return {
    hear(text) {
      const heard = lettersOf(text);
      const tail = heard.slice(-TAIL);
      if (!tail.length) return next;
      // The first of these letters was said that long ago.
      const isWhole = tail.length === heard.length;
      const start = isWhole ? began : wordsBack(spelled, next, tail.length);
      const from = Math.max(0, Math.min(start, next) - BACK);
      const to = Math.min(words.length, next + ON);
      const found = nearest(tail, spelled.slice(from, to), start - from);
      if (!found) return next;
      const place = from + found.next;
      const wrong = found.off / tail.length;
      const by = Math.abs(place - next);
      const isSure = by <= JUMP + tail.length / 6 || (wrong <= SURE && tail.length >= ENOUGH);
      if (wrong <= WRONG && isSure) next = place;
      return next;
    },
    rest() {
      began = next;
    },
  };
}

function wordsBack(spelled: string[][], next: number, letters: number): number {
  let word = next;
  for (let left = letters; word > 0 && left > 0; word--) left -= spelled[word - 1]?.length ?? 0;
  return word;
}

/**
 * The piece of `words` that is most like the letters that were heard. It begins with a word, and may end inside one.
 * `off` is how many letters are wrong, too many or missing.
 */
function nearest(
  heard: string[],
  words: string[][],
  start: number,
): { next: number; off: number } | undefined {
  type Way = { cost: number; off: number };
  const letters = words.flat();
  /** The word that begins at a letter, if one does. */
  const begins = new Map<number, number>();
  let at = 0;
  for (const [i, word] of words.entries()) {
    if (word.length) begins.set(at, i);
    at += word.length;
  }
  const never: Way = { cost: Number.POSITIVE_INFINITY, off: 0 };
  const more = ({ cost, off }: Way, by: number): Way => ({ cost: cost + by, off: off + by });
  const least = (a: Way, b: Way): Way => (b.cost < a.cost ? b : a);
  let ways: Way[] = Array.from({ length: letters.length + 1 }, (_, i) => {
    const word = begins.get(i);
    return word === undefined ? never : { cost: Math.abs(word - start) * FAR, off: 0 };
  });
  for (const letter of heard) {
    const row: Way[] = [];
    for (const [i, above] of ways.entries()) {
      const before = ways[i - 1];
      let way = more(above, 1);
      if (before) way = least(more(before, letters[i - 1] === letter ? 0 : 1), way);
      const left = row[i - 1];
      if (left) way = least(way, more(left, 1));
      row.push(way);
    }
    ways = row;
  }
  let best = never;
  let end = 0;
  for (const [i, way] of ways.entries()) if (way.cost < best.cost) [best, end] = [way, i];
  if (best === never) return undefined;
  at = 0;
  for (const [i, word] of words.entries()) {
    if (at + word.length > end) return { next: end - at >= word.length * SAID ? i + 1 : i, off: best.off };
    at += word.length;
    if (at === end) return { next: i + 1, off: best.off };
  }
  return { next: words.length, off: best.off };
}

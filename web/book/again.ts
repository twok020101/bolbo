import type { Book, Section } from '../../shared/book.ts';
import { guestsOf } from '../stories.ts';
import { type Kept, keep, keptIn } from './kept.ts';

/**
 * What was read comes back a few times, each time later: that is what makes it stay. A word whose meaning someone read,
 * and a section whose end they saw. All of it is kept on this phone only, with the book.
 */

/** When it comes back: the day, counted from 1970, and how many times it came. */
export type Again = { times: number; day: number };

/** A word whose meaning they read. */
export type Learnt = {
  word: string;
  /** Where they met it, as it stood on the page, and the language of that page. */
  sentence: string;
  lang: string;
  meaning: string;
  again: Again;
};

/** Days until it comes back, after each time that they knew it. Then it is theirs. */
const DAYS = [1, 3, 7, 21];
/** The oldest go first. A phone has little room, and nobody comes back to a hundred words. */
const MOST_WORDS = 60;
/** At one sitting: more than this would be homework. */
const MOST = 3;

const DAY = 24 * 3600_000;
/** By the clock of this phone, so that tomorrow begins at its midnight. */
export const dayOf = (time = new Date()): number =>
  Math.floor((time.getTime() - time.getTimezoneOffset() * 60_000) / DAY);

/** They can be asked at once, so that nobody has to wait a day to find this. */
const fresh = (): Again => ({ times: 0, day: dayOf() });

/** Days until it comes back. Undefined when it doesn't any more. */
export const daysAfter = ({ times }: Again, knew: boolean): number | undefined => (knew ? DAYS[times] : 1);

function after(again: Again, knew: boolean): Again | undefined {
  const days = daysAfter(again, knew);
  return days === undefined ? undefined : { times: again.times + (knew ? 1 : 0), day: dayOf() + days };
}

const isSame = (a: Learnt, b: Pick<Learnt, 'word' | 'sentence'>) =>
  a.word === b.word && a.sentence === b.sentence;

/** Without capitals and the marks around it. */
const plain = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

export function keepWord(id: string, found: Omit<Learnt, 'again'>): void {
  const { learnt = [] } = keptIn(id);
  const word = { ...found, word: plain(found.word), sentence: found.sentence.trim(), again: fresh() };
  if (!word.word || learnt.some((one) => isSame(one, word))) return;
  keep(id, { learnt: [...learnt, word].slice(-MOST_WORDS) });
}

/** They saw the end of this section. */
export function keepEnd(id: string, n: number): void {
  const { ends = {} } = keptIn(id);
  if (!(n in ends)) keep(id, { ends: { ...ends, [n]: fresh() } });
}

export type Card =
  | { kind: 'word'; book: Book; learnt: Learnt }
  /** `which` of the two questions about this section. */
  | { kind: 'section'; book: Book; n: Section['n']; which: number };

const isDue = (again: Again | null | undefined) => (again ? again.day <= dayOf() : false);

/** What comes back today: a question from someone who is in that section, a word, and so on. Of the first of these books that has something before the others. */
export function dueIn(books: Book[]): Card[] {
  const sections: Card[] = [];
  const learnt: Card[] = [];
  for (const book of books) {
    const kept: Kept = keptIn(book.id);
    for (const { n } of book.sections) {
      const again = kept.ends?.[n];
      if (again && isDue(again) && guestsOf(book.id, n)?.length)
        sections.push({ kind: 'section', book, n, which: (again.times % 2) + 1 });
    }
    for (const one of kept.learnt ?? []) {
      if (isDue(one.again)) learnt.push({ kind: 'word', book, learnt: one });
    }
  }
  return Array.from({ length: MOST }, (_, i) => [sections[i], learnt[i]])
    .flat()
    .filter((card) => card !== undefined);
}

/** Puts it away until it comes back. */
export function putAway(card: Card, knew: boolean): void {
  const { id } = card.book;
  const kept = keptIn(id);
  if (card.kind === 'section') {
    const again = kept.ends?.[card.n];
    // Null stays there, or it would begin anew the next time they see that page.
    if (again) keep(id, { ends: { ...kept.ends, [card.n]: after(again, knew) ?? null } });
    return;
  }
  keep(id, {
    learnt: (kept.learnt ?? []).flatMap((one) => {
      if (!isSame(one, card.learnt)) return [one];
      const again = after(one.again, knew);
      return again ? [{ ...one, again }] : [];
    }),
  });
}

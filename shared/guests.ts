import { chapterOf } from './book.ts';
import type { Guest } from './story.ts';

/** Who is there at the end of section `n`. */
export const guestsAt = (guests: Guest[], n: number): Guest[] =>
  guests.filter(
    ({ chapters, sections }) => sections?.includes(n) ?? chapters?.includes(chapterOf(n)) ?? true,
  );

/** The “I” of a whole book, as its guests are described: “He tells all of this himself”. Undefined where nobody says so. */
export const tellerOf = (guests: Guest[]): Guest['name'] | undefined =>
  guests.find(({ who, chapters }) => !chapters && /\b(?:You tell|S?[Hh]e tells) all of this\b/.test(who))
    ?.name;

/** What a phone has to know of them. */
export type Seen = Pick<Guest, 'id' | 'name' | 'picture' | 'h'>;

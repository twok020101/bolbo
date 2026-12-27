import { chapterOf } from './book.ts';
import type { Guest } from './story.ts';

/** Who is there at the end of section `n`. */
export const guestsAt = (guests: Guest[], n: number): Guest[] =>
  guests.filter(
    ({ chapters, sections }) => sections?.includes(n) ?? chapters?.includes(chapterOf(n)) ?? true,
  );

/** What a phone has to know of them. */
export type Seen = Pick<Guest, 'id' | 'name' | 'picture' | 'h'>;

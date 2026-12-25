import type { Film } from '../shared/telling.ts';

/** A family video is one film: the telling, and then each answer, in the order the server gives. */

/** The person who is looking reads "You" on their own card. */
export const withYou = (film: Film, mine: string | undefined, you: string): Film =>
  film.map((telling) => (telling.id === mine ? { ...telling, by: you } : telling));

/** Where the newest answer begins, in seconds. The start of the film when nobody has answered yet. */
export const newestAnswerAt = (film: Film): number =>
  film.slice(0, -1).reduce((secs, { audio }) => secs + audio.secs, 0);

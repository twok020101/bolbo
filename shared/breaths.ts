import { compareSpots, type Spot } from './book.ts';

/** What a voice says in one go when it reads a book aloud. The phone asks for one after the other. */

/** A sentence and its place in the chapter. */
export type Placed = { at: Spot; text: string };

/** One sentence, or short ones that follow each other in a paragraph. `to` is the last of them. */
export type Breath = { from: Spot; to: Spot; sentences: Placed[] };

/** In letters. A single short sentence sounds clipped, and a long text keeps them waiting for its first word. */
const [ENOUGH, MOST] = [120, 400];

const lettersIn = (sentences: Placed[]) => sentences.reduce((sum, { text }) => sum + text.length, 0);

/** Both sides cut a text the same way, so that they know a breath by the place where it begins. */
export function breathsOf(sentences: Placed[]): Breath[] {
  const breaths: Breath[] = [];
  for (const sentence of sentences) {
    const { at, text } = sentence;
    if (!/\p{L}/u.test(text)) continue; // a row of stars
    const last = breaths.at(-1);
    const letters = last ? lettersIn(last.sentences) : 0;
    if (last && last.to[0] === at[0] && letters < ENOUGH && letters + text.length <= MOST) {
      last.sentences.push(sentence);
      last.to = at;
    } else breaths.push({ from: at, to: at, sentences: [sentence] });
  }
  return breaths;
}

/** The breath that says this place, or the first one after it. -1 when there is none. */
export const breathAt = (breaths: Breath[], spot: Spot): number =>
  breaths.findIndex(({ to }) => compareSpots(to, spot) >= 0);

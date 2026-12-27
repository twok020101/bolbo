import { comparePoints, type Point, type Spot } from './book.ts';
import { speechIn } from './speech.ts';

/**
 * What a voice says in one go when it reads a book aloud. The phone asks for one after the other. Both sides cut a text
 * the same way, so that they know a breath by the place where it begins.
 */

/** The sentences of a block, or some of them, the first of which is at `at` in the chapter. */
export type Paragraph = {
  at: Spot;
  sentences: string[];
  /** Who says each piece of speech in it, as in `Block`. */
  who?: string[] | undefined;
};

/** A sentence, or a part of one that only one voice says. */
type Piece = { at: Point; text: string };

/** Short pieces of one voice that follow each other are one breath. `who` is nobody for what the narrator says. */
export type Breath = { who?: string | undefined; pieces: Piece[] };

/**
 * In letters. A single short sentence sounds clipped, and a long text keeps them waiting for its first word. So a sentence
 * of more than `LONG` is said in parts.
 */
const [ENOUGH, LONG, MOST] = [120, 260, 400];

const lettersIn = ({ pieces }: Breath) => pieces.reduce((sum, { text }) => sum + text.length, 0);

export const breathsOf = (paragraphs: Paragraph[]): Breath[] => paragraphs.flatMap(breathsIn);

function breathsIn(paragraph: Paragraph): Breath[] {
  const breaths: Breath[] = [];
  for (const { who, ...piece } of cut(paragraph)) {
    if (!/\p{L}/u.test(piece.text)) continue; // a row of stars
    const last = breaths.at(-1);
    const letters = last ? lettersIn(last) : 0;
    if (last && last.who === who && letters < ENOUGH && letters + piece.text.length <= MOST)
      last.pieces.push(piece);
    else breaths.push({ who, pieces: [piece] });
  }
  return breaths;
}

/** Where a voice would breathe in a long sentence: best where something new begins, or else after a comma. */
const [NEW, COMMA] = [/[;:—–]["”’']?\s+/g, /,["”’']?\s+/g];

function partsOf({ at: [block, sentence, start], text }: Piece): Piece[] {
  const parts: Piece[] = [];
  let from = 0;
  const endOf = (mark: RegExp, least: number, most: number) =>
    [...text.matchAll(mark)]
      .map(({ index, 0: { length } }) => index + length)
      .filter((end) => end >= least && end <= most && text.length - end >= ENOUGH)
      .at(-1);
  while (text.length - from > LONG) {
    const [least, most] = [from + ENOUGH, from + LONG];
    const end = endOf(NEW, least, most) ?? endOf(COMMA, least, most) ?? endOf(COMMA, least, from + MOST);
    if (end === undefined) break;
    parts.push({ at: [block, sentence, start + from], text: text.slice(from, end) });
    from = end;
  }
  return [...parts, { at: [block, sentence, start + from], text: text.slice(from) }];
}

/** Before what someone says in a play. Once they have a voice of their own, nobody needs to say their name. */
const NAME = /^\S+\s?—\s?$/;

/** Cut wherever another voice begins. A translation with other quotation marks has only one voice. */
function cut({
  at: [block, first],
  sentences,
  who = [],
}: Paragraph): (Piece & { who?: string | undefined })[] {
  const speech = who.length > 0 ? speechIn(sentences) : [];
  const isKnown = speech.length === who.length;
  let end = 0;
  return sentences.flatMap((sentence, i) => {
    const start = end;
    end += sentence.length;
    const inside = isKnown ? speech.flat().filter((edge) => edge > start && edge < end) : [];
    const edges = [...new Set([start, ...inside, end])];
    return edges.slice(0, -1).flatMap((from, e) => {
      const text = sentence.slice(from - start, (edges[e + 1] ?? end) - start);
      const name = isKnown ? who[speech.findIndex(([a, b]) => a <= from && from < b)] : undefined;
      if (from === 0 && who[0] && isKnown && NAME.test(text)) return [];
      const parts = partsOf({ at: [block, first + i, from - start], text });
      return parts.map((part) => ({ ...part, who: name || undefined }));
    });
  });
}

/** The breath that says this place, or the first one after it. -1 when there is none. */
export const breathAt = (breaths: Breath[], point: Point): number =>
  breaths.findIndex(({ pieces }) => {
    const last = pieces.at(-1);
    return last && comparePoints([last.at[0], last.at[1], last.at[2] + last.text.length], point) > 0;
  });

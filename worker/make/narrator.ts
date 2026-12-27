import type { Spot } from '../../shared/book.ts';
import type { Breath, Placed } from '../../shared/breaths.ts';
import type { Language } from '../../shared/languages.ts';

/** Who reads a book aloud, and what they say. No services and no files, so a script can do the same. */

/** Sarvam's storytellers. The first one reads whatever has none of its own. */
const NARRATOR = 'roopa_hi_narration';
const NARRATORS: { [lang in Language]?: string } = {
  en: 'shubh_en_narration_gentle',
  ta: 'gokul_ta_narration',
};
export const narratorFor = (lang: Language): string => NARRATORS[lang] ?? NARRATOR;

/** The sentences of `blocks`, the first of which is at `from` in its chapter. */
export const placedFrom = (from: Spot, blocks: string[][]): Placed[] =>
  blocks.flatMap((sentences, i) =>
    sentences.map((text, s): Placed => ({ at: [from[0] + i, i ? s : from[1] + s], text })),
  );

/** Bulbul takes 2,500 letters. No sentence of a real book is that long. */
const MOST_LETTERS = 2400;

export const wordsIn = ({ sentences }: Breath): string =>
  sentences
    .map(({ text }) => text)
    .join('')
    .trim()
    .slice(0, MOST_LETTERS);

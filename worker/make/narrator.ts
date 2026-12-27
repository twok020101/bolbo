import type { Spot } from '../../shared/book.ts';
import type { Breath, Placed } from '../../shared/breaths.ts';
import type { Language } from '../../shared/languages.ts';

/** Who reads a book aloud, and what they say. No services and no files, so a script can do the same. */

/** Sarvam's narrators, each at home in the language. Where it has none, the one that sounds most like it. */
const NARRATORS: Record<Language, string> = {
  hi: 'roopa_hi_narration',
  en: 'shubh_en_audiobook',
  bn: 'roopa_bn_conversational',
  mr: 'neha_mr_narration',
  te: 'lavanya_te_narration',
  ta: 'meenakshi_ta_narration',
  gu: 'pooja_gu_conversational',
  kn: 'hamsa_kn_narration',
  ml: 'anagha_ml_companion',
  pa: 'harpreet_pa_narration',
  od: 'debasish_or_narration',
};
/** The younger brother tells this story himself. */
const BROTHER = 'shubh_hi_stories_mixed';
const IN_HINDI: Record<string, string> = {
  'bade-bhai-sahab': BROTHER,
  'bade-bhai-sahab-original': BROTHER,
};

export const narratorFor = (book: string, lang: Language): string =>
  (lang === 'hi' && IN_HINDI[book]) || NARRATORS[lang];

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

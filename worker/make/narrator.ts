import type { Spot } from '../../shared/book.ts';
import type { Breath, Paragraph } from '../../shared/breaths.ts';
import { CASTS, type Part } from '../../shared/casts.ts';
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
/** A boy or a man tells these stories himself. */
const HIMSELF = 'shubh_hi_stories_mixed';
const IN_HINDI: Record<string, string> = {
  'bade-bhai-sahab': HIMSELF,
  'bade-bhai-sahab-original': HIMSELF,
  nasha: HIMSELF,
};

/** Everyone in a book who has no voice of their own. Only where Sarvam has one that the narrator hasn't. */
const ANYONE: Record<Language, Partial<Record<Part['is'], string>>> = {
  hi: { woman: 'sarika_hi_conversation', man: 'amit_hi_conversational' },
  en: { woman: 'amelia_en_conversational', man: 'dev_en_conversational' },
  bn: { man: 'arnab_bn_conversation' },
  mr: { woman: 'ritu_mr_narration', man: 'soham_mr_narration' },
  te: { woman: 'sravani_te_companion', man: 'charan_te_companion' },
  ta: { woman: 'nila_ta_customer', man: 'vijay_ta_narration' },
  gu: { man: 'bhavik_gu_conversation' },
  kn: { woman: 'chaitra_kn_conversation', man: 'chetan_kn_conversation' },
  ml: { woman: 'nimisha_ml_companion', man: 'midhun_ml_companion' },
  pa: { man: 'anand_pa_conversation' },
  od: { woman: 'rashmita_or_companion', man: 'niranjan_or_companion' },
};

/** The voice of `who`, as `Block.who` has them. Nobody: the narrator. */
export function voiceFor(book: string, lang: Language, who?: string): string {
  const part = who ? CASTS[book]?.[who] : undefined;
  const own = part && (part.voices?.[lang] ?? ANYONE[lang][part.is]);
  return own ?? ((lang === 'hi' && IN_HINDI[book]) || NARRATORS[lang]);
}

/** What there is to read in a section, as in `SectionText`. */
type Text = { from: Spot; blocks: string[][]; who?: (string[] | undefined)[] };

export const paragraphsOf = ({ from, blocks, who }: Text): Paragraph[] =>
  blocks.map((sentences, i) => ({
    at: [from[0] + i, i ? 0 : from[1]],
    sentences,
    who: who?.[i],
  }));

/** Bulbul takes 2,500 letters. No sentence of a real book is that long. */
const MOST_LETTERS = 2400;

export const wordsIn = ({ pieces }: Breath): string =>
  pieces
    .map(({ text }) => text)
    .join('')
    .trim()
    .slice(0, MOST_LETTERS);

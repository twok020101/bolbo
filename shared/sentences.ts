/** Cuts a text into sentences, once, when a book comes in. Everything after that points at sentences by number. */

const cutters: Record<string, Intl.Segmenter> = {};

/**
 * After these a full stop is no end: "Mr. Holmes", "J. Watson", "डॉ. राय". Not after "I", which ends sentences too:
 * "He is taller than I."
 */
const TITLE =
  /(?:^|[\s("'‘“—-])(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Gen|Lt|Sgt|Rev|Hon|Messrs|Mme|Mlle|Sr|Jr|vs|viz|cf|[A-HJ-Z]|डॉ|डा|प्रो|पं|मि|श्री|[क-ह])\.\s*$/u;
/** Nor after these, when a number follows: "No. 5". "No." alone is an answer. */
const COUNTED = /(?:^|[\s("'‘“])(?:Nos?|Vol|pp?|Fig|Ch)\.\s*$/i;
/**
 * Closing marks belong to the sentence before them, and so does what goes on in a small letter: "“Oh!” she said." A
 * straight quotation mark closes only when a space follows it.
 */
const GOES_ON = /^(?:[”)\]—–-]|["'’](?:\s|$)|["'“‘(]*\p{Ll})/u;
/** A line of stars, or the empty line between two verses. */
const NO_WORDS = /^[^\p{L}\p{N}]*$/u;

/** Where each sentence starts. The first is always 0. */
export function sentenceStarts(text: string, lang: string): number[] {
  cutters[lang] ??= new Intl.Segmenter(lang, { granularity: 'sentence' });
  const starts = [0];
  for (const { segment, index } of cutters[lang].segment(text)) {
    const before = text.slice(starts.at(-1), index);
    const counted = COUNTED.test(before) && /^\d/.test(segment);
    const joined = TITLE.test(before) || counted || GOES_ON.test(segment) || NO_WORDS.test(segment);
    if (index > 0 && !joined) starts.push(index);
  }
  return starts;
}

export const countWords = (text: string): number => text.match(/\S+/g)?.length ?? 0;

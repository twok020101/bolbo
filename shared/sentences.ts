/** Cuts a text into sentences, once, when a book comes in. Everything after that points at sentences by number. */

const cutters: Record<string, Intl.Segmenter> = {};

/** After these a full stop is no end: "Mr. Holmes", "J. Watson". */
const SHORT =
  /(?:^|[\s("'‘“])(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Gen|Lt|Rev|Sr|Jr|No|vs|etc|\p{Lu}|डॉ|डा|पं|मि|श्री)\.\s*$/u;
/** Closing marks belong to the sentence before them, and so does what goes on in a small letter: "“Oh!” she said." */
const GOES_ON = /^(?:["'’”)\]—–-]|\p{Ll})/u;

/** Where each sentence starts. The first is always 0. */
export function sentenceStarts(text: string, lang: string): number[] {
  cutters[lang] ??= new Intl.Segmenter(lang, { granularity: 'sentence' });
  const starts = [0];
  for (const { segment, index } of cutters[lang].segment(text)) {
    const before = text.slice(starts.at(-1), index);
    if (index > 0 && !SHORT.test(before) && !GOES_ON.test(segment)) starts.push(index);
  }
  return starts;
}

export const countWords = (text: string): number => text.match(/\S+/g)?.length ?? 0;

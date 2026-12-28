import type { Word } from '../../shared/telling.ts';

/** The words `from` to `to`, both included. */
type Stretch = { from: number; to: number };
export type Sentence = Stretch & { text: string };

/** Saaras often writes several things that happen as one sentence. In a longer stretch, a change of scene would be lost. */
const ONE_SCENE = 10;
/** Of a caption in another language: long enough for nearly every sentence, and still close to the voice. */
export const CAPTION_WORDS = 24;
/** Seconds of quiet that end a sentence when there is no full stop. */
const PAUSE = 0.7;
const ENDS_SENTENCE = /[.?!।॥…]["'”’)]*$/;
/** Words that start the next thing that happens, in Hindi, Marathi and English. Not पर, which is also “on”. */
const STARTS_NEXT = /^(और|फिर|तो|लेकिन|मगर|आणि|मग|पण|and|then|but|so|aur|phir|fir|toh|lekin|magar)$/i;

/** A sentence of more than `most` words becomes several. */
export function splitSentences(words: Word[], most = ONE_SCENE): Sentence[] {
  const stretches: Stretch[] = [];
  let from = 0;
  for (const [to, word] of words.entries()) {
    const next = words[to + 1];
    if (next && !ENDS_SENTENCE.test(word.w) && next.s - word.e < PAUSE) continue;
    stretches.push(...shortened(words, { from, to }, most));
    from = to + 1;
  }
  return stretches.map((stretch) => ({
    ...stretch,
    text: textOf(words.slice(stretch.from, stretch.to + 1)),
  }));
}

export const textOf = (words: Word[]) => words.map(({ w }) => w).join(' ');

/** Splits a long sentence at a breath, a comma or an “and then”, as near the middle as possible. */
function shortened(words: Word[], { from, to }: Stretch, most: number): Stretch[] {
  const count = to - from + 1;
  if (count <= most) return [{ from, to }];
  const middle = (from + to) / 2;
  let best = from;
  let bestScore = -Infinity;
  for (let i = from + 2; i < to - 2; i++) {
    const breath = (words[i + 1]?.s ?? 0) - (words[i]?.e ?? 0);
    const comma = words[i]?.w.endsWith(',') ? 0.5 : 0;
    const starts = STARTS_NEXT.test(words[i + 1]?.w ?? '') ? 0.3 : 0;
    const score = breath + comma + starts - Math.abs(i - middle) / count;
    if (score > bestScore) [best, bestScore] = [i, score];
  }
  return [...shortened(words, { from, to: best }, most), ...shortened(words, { from: best + 1, to }, most)];
}

/** Gives typed words times from `from` to `to`: longer words get more. */
export function spread(text: string, from: number, to: number): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  const letters = words.reduce((sum, w) => sum + w.length + 1, 0);
  let at = from;
  return words.map((w) => {
    const s = at;
    at += ((w.length + 1) / letters) * (to - from);
    return { w, s, e: at };
  });
}

/** Speech to text can be a little off, and no word may reach into the next part. Rounded to milliseconds. */
export function between(words: Word[], from: number, to: number): Word[] {
  const tidy = (time: number) => Math.round(Math.min(Math.max(time, from), to) * 1000) / 1000;
  return words.map(({ w, s, e }) => ({ w, s: tidy(s), e: tidy(e) }));
}

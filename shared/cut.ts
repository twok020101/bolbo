import type { Word } from './telling.ts';

/** A stretch of sound that is taken out: from, to. In seconds. */
export type Cut = [from: number, to: number];

/** Where a moment in the recording ends up once the cuts are made. `cuts` are in order and never overlap. */
export function afterCuts(at: number, cuts: Cut[]): number {
  let gone = 0;
  for (const [from, to] of cuts) {
    if (at <= from) break;
    gone += Math.min(at, to) - from;
  }
  return at - gone;
}

export function shiftWords(words: Word[], cuts: Cut[]): Word[] {
  return words.map(({ w, s, e }) => ({ w, s: afterCuts(s, cuts), e: afterCuts(e, cuts) }));
}

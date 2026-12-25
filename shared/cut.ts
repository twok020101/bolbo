import type { Word } from './telling.ts';

/** A stretch of sound that is taken out: from, to. In seconds. */
export type Cut = [from: number, to: number];

/**
 * Sounds people make while they think, in Hindi and in Latin letters. "आ" (come), "उ", "हम" and "aa" are
 * left out on purpose, because they are also words.
 */
const FILLERS = [
  /^(अ[ंँ]?)+$/, // अ, अं, अँ
  /^उ([ंँ]|(ह्)*ह)$/, // उं, उँ, उह, उह्ह
  /^[अउ](म्?)+$/, // उम, उम्म, अम्म
  /^ह्?(म्)+म$|^ह्म$/, // हम्म, ह्म्म
  /^(u+h+m*|u+m+|a+h+m+|a{2,}h+|e+rm?|h+m+|m{2,})$/, // uh, uhm, umm, ahm, aah, er, erm, hmm, mm
];

export function isFiller(word: string): boolean {
  const letters = word
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}]/gu, '');
  return FILLERS.some((filler) => filler.test(letters));
}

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

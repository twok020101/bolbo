import type { Word } from './telling.ts';

/** A stretch of sound that is taken out: from, to. In seconds. */
export type Cut = [from: number, to: number];

/** A pause longer than this is shortened. */
const LONG_PAUSE = 0.6;
/** Quiet left on each side of a cut, so that words don't run into each other. */
const BREATH = 0.2;
/** A filler starts and ends a little outside the times that speech to text gives. */
const FILLER_EDGE = 0.04;
/** Less than this is only the edge of a real word. */
const SHORTEST_FILLER = 0.12;
/** Times from speech to text can be this far off, so a filler this close to a pause belongs to it. */
const FILLER_NEAR = 0.15;
/** A pause this close to the start or the end of the recording reaches it. */
const EDGE = 0.05;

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

/** A stretch without a real word, and where the first filler in it starts and the last one ends, if any. */
type Gap = { from: number; to: number; fillerFrom: number; fillerTo: number };

/**
 * Decides what to take out of a recording of `secs` seconds. Pauses are quiet stretches, fillers come from
 * speech to text. Pauses are shortened, never removed, and a real word is never cut.
 */
export function planCuts(pauses: Cut[], fillers: Cut[], words: Word[], secs: number): Cut[] {
  const spoken = words.filter(({ w }) => !isFiller(w));
  // A word on the edge of a pause has a sloppy time. A word in the middle of one was said softly.
  const quiet = pauses.flatMap((pause) =>
    aroundWords(
      pause,
      spoken.filter(({ s, e }) => s > pause[0] && e < pause[1]),
    ),
  );
  const sounds = fillers
    .flatMap(([from, to]) => aroundWords([from - FILLER_EDGE, to + FILLER_EDGE], spoken))
    .filter(([from, to]) => to - from > SHORTEST_FILLER);

  const cuts: Cut[] = [];
  for (const { from, to, fillerFrom, fillerTo } of findGaps(quiet, sounds, spoken)) {
    const hasFiller = fillerFrom < fillerTo;
    if (!hasFiller && to - from <= LONG_PAUSE) continue;
    const quietBefore = hasFiller ? fillerFrom - from : BREATH;
    const quietAfter = hasFiller ? to - fillerTo : BREATH;
    const start = from <= EDGE ? 0 : from + Math.min(BREATH, quietBefore);
    const end = to >= secs - EDGE ? secs : to - Math.min(BREATH, quietAfter);
    if (end > start) cuts.push([start, end]);
  }
  return cuts;
}

/** The parts of a stretch that no word covers. */
function aroundWords([from, to]: Cut, words: Word[]): Cut[] {
  const free: Cut[] = [];
  let at = from;
  for (const { s, e } of words) {
    if (e <= at || s >= to) continue;
    if (s > at) free.push([at, s]);
    at = e;
  }
  if (at < to) free.push([at, to]);
  return free;
}

/** Joins quiet and fillers that follow each other, so that "… umm …" becomes one short pause. */
function findGaps(quiet: Cut[], sounds: Cut[], words: Word[]): Gap[] {
  const stretches: Gap[] = [
    ...quiet.map(([from, to]) => ({ from, to, fillerFrom: Infinity, fillerTo: -Infinity })),
    ...sounds.map(([from, to]) => ({ from, to, fillerFrom: from, fillerTo: to })),
  ];
  const gaps: Gap[] = [];
  for (const next of stretches.sort((a, b) => a.from - b.from)) {
    const last = gaps.at(-1);
    if (!last || !follows(last, next, words)) {
      gaps.push(next);
      continue;
    }
    last.to = Math.max(last.to, next.to);
    last.fillerFrom = Math.min(last.fillerFrom, next.fillerFrom);
    last.fillerTo = Math.max(last.fillerTo, next.fillerTo);
  }
  return gaps;
}

function follows(last: Gap, next: Gap, words: Word[]): boolean {
  if (next.from <= last.to) return true;
  const besideFiller = last.fillerTo >= last.to - FILLER_NEAR || next.fillerFrom <= next.from + FILLER_NEAR;
  return (
    besideFiller &&
    next.from <= last.to + FILLER_NEAR &&
    !words.some(({ s, e }) => s < next.from && e > last.to)
  );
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

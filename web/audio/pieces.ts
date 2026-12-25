import type { Cut } from '../../shared/cut.ts';
import { PIECE } from '../../shared/limits.ts';

/** An MP3 comes out a little longer than the sound that went in. */
const LONGEST = PIECE - 0.25;
/** Each piece costs money, so there are few. Less than the longest, to leave room for finding a pause. */
const USUAL = 24;
/** A cut may be this far from where equal pieces would put it. */
const ROOM = 6;
/** The cut goes in the middle of this much quiet. */
const QUIET = 0.6;
/** Loudness is needed at this step. All of these are in seconds. */
export const PIECE_STEP = 0.1;

/**
 * Splits a recording into stretches that speech to text accepts, cutting where it is quietest so that no word
 * is halved. `levels` is the loudness of every PIECE_STEP.
 */
export function planPieces(levels: number[], secs: number): Cut[] {
  const pieces: Cut[] = [];
  let from = 0;
  for (let left = Math.ceil(secs / USUAL) - 1; left > 0; left--) {
    const equal = from + (secs - from) / (left + 1);
    const earliest = Math.max(equal - ROOM, secs - left * LONGEST);
    const latest = Math.min(equal + ROOM, from + LONGEST);
    const to = quietest(levels, earliest, latest);
    pieces.push([from, to]);
    from = to;
  }
  return [...pieces, [from, secs]];
}

function quietest(levels: number[], earliest: number, latest: number): number {
  const half = Math.round(QUIET / 2 / PIECE_STEP);
  let lowest = Infinity;
  let best = latest;
  for (let i = Math.ceil(earliest / PIECE_STEP); i <= latest / PIECE_STEP; i++) {
    const around = levels.slice(Math.max(0, i - half), i + half);
    const loudness = around.reduce((sum, level) => sum + level, 0) / around.length;
    if (loudness >= lowest) continue;
    lowest = loudness;
    best = i * PIECE_STEP;
  }
  return best;
}

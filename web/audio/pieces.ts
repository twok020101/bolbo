import type { Cut } from '../../shared/cut.ts';
import { ANSWER_PIECE, PIECE } from '../../shared/limits.ts';

/** An MP3 comes out a little longer than the sound that went in. */
const LONGEST = PIECE - 0.25;
const SHORTEST = LONGEST / 2;
/** Levels are asked for at this step, in seconds. */
export const PIECE_STEP = 0.1;
/** The cut goes in the middle of this much quiet. */
const QUIET = 0.6;

/**
 * Splits a recording into stretches that speech to text accepts, cutting where it is quietest so that no word
 * is halved. `levels` is the loudness of every PIECE_STEP.
 */
export function planPieces(levels: number[], secs: number): Cut[] {
  const pieces: Cut[] = [];
  let from = 0;
  while (secs - from > LONGEST) {
    // Never so early that what is left would need more pieces than there are.
    const left = ANSWER_PIECE - pieces.length - 1;
    const earliest = Math.max(from + SHORTEST, secs - left * LONGEST);
    const to = quietest(levels, earliest, from + LONGEST);
    pieces.push([from, to]);
    from = to;
  }
  return [...pieces, [from, secs]];
}

function quietest(levels: number[], earliest: number, latest: number): number {
  const half = Math.round(QUIET / 2 / PIECE_STEP);
  const last = Math.floor(latest / PIECE_STEP);
  let best = last;
  let lowest = Infinity;
  for (let i = Math.ceil(earliest / PIECE_STEP); i <= last; i++) {
    const around = levels.slice(Math.max(0, i - half), i + half);
    const loudness = around.reduce((sum, level) => sum + level, 0) / around.length;
    if (loudness >= lowest) continue;
    lowest = loudness;
    best = i;
  }
  return best * PIECE_STEP;
}

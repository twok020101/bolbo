import { expect, it } from 'vitest';
import { PIECE, TALK_IN_ALL } from '../../shared/limits.ts';
import { PIECE_STEP, planPieces } from '../../web/audio/pieces.ts';

/** Talking all the time, except in these pauses. */
function levels(secs: number, pauses: [number, number][] = []): number[] {
  return Array.from({ length: Math.floor(secs / PIECE_STEP) }, (_, i) => {
    const at = i * PIECE_STEP;
    return pauses.some(([from, to]) => at >= from && at < to) ? -60 : -20 - (i % 7);
  });
}

it('sends a short telling whole', () => {
  expect(planPieces(levels(20), 20)).toEqual([[0, 20]]);
});

it('cuts in a pause, not in a word', () => {
  const [first, second] = planPieces(levels(45, [[24, 25]]), 45);
  expect(first?.[1]).toBeGreaterThan(24.2);
  expect(first?.[1]).toBeLessThan(24.8);
  expect(second).toEqual([first?.[1], 45]);
});

it('keeps every piece under the limit, and never needs more than six', () => {
  // The worst place for pauses: always as early as a cut can go.
  const early: [number, number][] = [18, 36, 54, 72, 90, 108].map((at) => [at, at + 1]);
  for (let secs = 1; secs <= TALK_IN_ALL + 0.5; secs += 0.5) {
    for (const pauses of [[], early]) {
      const pieces = planPieces(levels(secs, pauses), secs);
      expect(pieces.length).toBeLessThanOrEqual(6);
      expect(pieces.at(0)?.[0]).toBe(0);
      expect(pieces.at(-1)?.[1]).toBe(secs);
      pieces.forEach(([from, to], i) => {
        expect(to - from).toBeLessThan(PIECE);
        expect(to).toBeGreaterThan(from);
        if (i) expect(from).toBe(pieces[i - 1]?.[1]);
      });
    }
  }
});

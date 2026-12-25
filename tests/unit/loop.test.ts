import { expect, it } from 'vitest';
import { seamless } from '../../web/stage/loop.ts';

it('ends where it begins, so that a loop has no seam', () => {
  // Every sample is its own place in the tune.
  const tune = Float32Array.from({ length: 100 }, (_, i) => i);
  const looped = seamless(tune, 20);
  expect(looped).toHaveLength(80);
  expect([looped.at(-1), looped[0]]).toEqual([79, 80]);
  expect([...looped.slice(20)]).toEqual([...tune.slice(20, 80)]);
  expect(tune[0]).toBe(0);
});

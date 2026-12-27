import { describe, expect, it } from 'vitest';
import { heardIn, timesOf } from '../../web/book/timing.ts';

const RATE = 8000;
/** A voice that talks for so many seconds, rests, talks again and so on. */
const voice = (...secs: number[]) =>
  Float32Array.from(
    secs.flatMap((length, i) =>
      Array.from({ length: Math.round(length * RATE) }, (_, t) => (i % 2 ? 0.001 : 0.3 * Math.sin(t / 3))),
    ),
  );

describe('when words are said', () => {
  it('finds where a voice starts, rests and ends', () => {
    const { from, to, rests } = heardIn(voice(0, 0.2, 1, 0.3, 2, 0.06, 1, 0.5), RATE);
    expect(from).toBeCloseTo(0.2, 1);
    expect(to).toBeCloseTo(4.56, 1);
    // One as short as inside a word is none.
    expect(rests).toHaveLength(1);
    expect(rests[0]?.from).toBeCloseTo(1.2, 1);
    expect(rests[0]?.to).toBeCloseTo(1.5, 1);
  });

  it('hears nothing in silence', () => {
    expect(heardIn(new Float32Array(RATE), RATE).rests).toEqual([]);
    expect(timesOf(['a', 'b'], heardIn(new Float32Array(RATE), RATE)).every(Number.isFinite)).toBe(true);
  });

  it('gives longer words more time', () => {
    expect(timesOf(['abc', 'abcdefg', 'abc'], { from: 1, to: 5, rests: [] })).toEqual([1, 2, 4]);
  });

  it('puts a rest where the sentence has one, however fast each half is said', () => {
    const words = 'Down, down, down. Would the fall never come to an end?'.split(' ');
    // The first three words are said slowly.
    const heard = { from: 0, to: 5, rests: [{ from: 2, to: 2.6 }] };
    const times = timesOf(words, heard);
    expect(times).toHaveLength(words.length);
    expect(times[2]).toBeLessThan(2);
    expect(times[3]).toBe(2.6);
  });

  it('is not misled by a rest inside a phrase', () => {
    const words = 'She was considering in her own mind, as well as she could.'.split(' ');
    const heard = {
      from: 0,
      to: 4,
      rests: [
        { from: 0.7, to: 0.85 },
        { from: 2.2, to: 2.6 },
      ],
    };
    const times = timesOf(words, heard);
    expect(times[7]).toBe(2.6);
    for (const [i, time] of times.entries()) expect(time).toBeGreaterThan(times[i - 1] ?? -1);
  });

  it('knows the vowel signs of Hindi', () => {
    // Five letters each, whatever stands around them.
    const [, second = 0, third = 0] = timesOf(['किताबें', 'लड़कपन', 'क'], { from: 0, to: 1, rests: [] });
    expect(second).toBeGreaterThan(0.25);
    expect(third).toBeLessThan(1);
  });
});

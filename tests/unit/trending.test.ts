import { describe, expect, it } from 'vitest';
import { order, type Reel, worth } from '../../worker/trending.ts';

const NOW = Date.UTC(2026, 11, 28);
const HOUR = 3600_000;

/** Someone's telling from yesterday that nobody has watched. Every one has another teller and book, unless said. */
const reel = (id: string, more: Partial<Reel> = {}): Reel => ({
  id,
  teller: `teller of ${id}`,
  story: `book of ${id}`,
  part: 1,
  at: NOW - 24 * HOUR,
  seen: 0,
  followed: 0,
  viewers: 0,
  weight: 0,
  points: 0,
  ...more,
});
/** Watched by this many people today, who gave it so many points each. */
const watched = (viewers: number, each: number) => ({ viewers, weight: viewers, points: viewers * each });
const inOrder = (...reels: Reel[]) => order(reels, NOW).join('');

describe('what a telling is worth', () => {
  const of = (more: Partial<Reel>) => worth(reel('a', more), NOW);

  it('grows with what people thought of it, and with how many they were', () => {
    expect(of(watched(5, 4))).toBeGreaterThan(of(watched(5, 1)));
    expect(of(watched(20, 4))).toBeGreaterThan(of(watched(5, 4)));
    expect(of(watched(20, -1))).toBeLessThan(of({}));
  });

  it('is not decided by one heart', () => {
    expect(of(watched(1, 7))).toBeLessThan(of(watched(12, 3)));
  });

  it('is twice as much in the first hour, and falls from there', () => {
    const ages = [0, 12, 24, 240].map((hours) => of({ at: NOW - hours * HOUR }));
    expect(ages).toEqual(ages.toSorted((a, b) => b - a));
    expect((ages[0] ?? 0) / (ages[3] ?? 1)).toBeCloseTo(2, 0);
  });
});

describe('the order', () => {
  it('starts with the best, and gives every 4th place to one that hardly anyone has seen', () => {
    const known = [...'abcde'].map((id, i) => reel(id, watched(20, 5 - i)));
    expect(inOrder(...known, reel('n'))).toBe('abcnde');
    expect(inOrder(...known, reel('n'), reel('m', watched(3, -1)))).toBe('abcndem');
  });

  it('puts what they have seen last, the best of it first', () => {
    const [good, better] = [reel('g', watched(20, 3)), reel('b', watched(20, 4))];
    expect(inOrder({ ...good, seen: 1 }, { ...better, seen: 1 }, reel('n', watched(20, -1)))).toBe('nbg');
  });

  it('shows the sections of a book in the order they are read', () => {
    const same = { teller: 'meera', story: 'alice' };
    const third = reel('3', { ...same, part: 201, ...watched(20, 6) });
    const second = reel('2', { ...same, part: 102 });
    expect(inOrder(third, second, reel('1', { ...same, part: 101 }))).toBe('123');
  });

  it('has only the newest when a section was told twice', () => {
    const same = { teller: 'meera', story: 'alice' };
    const before = reel('b', { ...same, at: NOW - 30 * HOUR, ...watched(20, 6) });
    expect(inOrder(before, reel('n', same))).toBe('n');
    expect(inOrder({ ...before, seen: 1 }, reel('n', { ...same, seen: 1 }))).toBe('n');
  });

  it('puts someone else between two of the same teller, unless there is nobody', () => {
    const [first, second] = ['1', '2'].map((id) => reel(id, { teller: 'meera', ...watched(20, 5) }));
    if (!first || !second) throw new Error('two');
    expect(inOrder(first, second, reel('x', watched(20, 3)))).toMatch(/^[12]x[12]$/);
    expect(inOrder(first, second)).toHaveLength(2);
  });

  it('lifts the people they follow', () => {
    expect(inOrder(reel('a', watched(20, 4)), reel('f', { ...watched(20, 3), followed: 1 }))).toBe('fa');
  });

  it('stops at 200, and copes with nothing', () => {
    const many = Array.from({ length: 250 }, (_, i) => reel(`${i}`));
    expect(new Set(order(many, NOW)).size).toBe(200);
    expect(order([], NOW)).toEqual([]);
  });
});

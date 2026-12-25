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
  stayed: 0,
  points: 0,
  ...more,
});
/** Watched by this many people today, who gave it so many points each. */
const watched = (viewers: number, each: number) => ({
  viewers,
  weight: viewers,
  stayed: viewers,
  points: viewers * each,
});
/** It was on screen for this many people today, and they all left at once. */
const left = (viewers: number) => ({ viewers, weight: viewers });
const inOrder = (...reels: Reel[]) => order(reels, NOW).join('');

describe('what a telling is worth', () => {
  const of = (more: Partial<Reel>) => worth(reel('a', more), NOW);

  it('grows with what people thought of it, and with how many they were', () => {
    expect(of(watched(5, 4))).toBeGreaterThan(of(watched(5, 1)));
    expect(of(watched(20, 4))).toBeGreaterThan(of(watched(5, 4)));
    expect(of(left(2))).toBeLessThan(of({}));
    expect(of(left(20))).toBeLessThan(of(left(2)));
  });

  it('is not spoiled by a crowd that leaves at once', () => {
    const { points, ...good } = watched(10, 4);
    const crowded = { ...good, points, viewers: 40, weight: 40 };
    expect(of(crowded)).toBeGreaterThan(of({}));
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
    expect(inOrder(...known, reel('n'), reel('m', left(3)))).toBe('abcndem');
  });

  it('puts what they have seen last, the best of it first', () => {
    const [good, better] = [reel('g', watched(20, 3)), reel('b', watched(20, 4))];
    expect(inOrder({ ...good, seen: 1 }, { ...better, seen: 1 }, reel('n', left(20)))).toBe('nbg');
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
    // Also when nobody stayed for any of them.
    const bad = ['1', '2', '3'].map((id) => reel(id, { teller: 'meera', ...left(200) }));
    expect(inOrder(...bad, reel('x', left(250)))).toMatch(/^[123]x[123]{2}$/);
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

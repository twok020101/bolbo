import { describe, expect, it } from 'vitest';
import { filmOf } from '../../shared/book.ts';
import type { Actor, Stage } from '../../shared/story.ts';
import { inARow } from '../../web/stage/curtain.ts';

const sections = [101, 102, 103, 201, 202].map((n) => ({
  n,
  from: [0, 0] as [number, number],
  words: 0,
  tellable: true,
}));

describe('the parts of a film', () => {
  it.each([
    ['those that follow each other', [102, 101, 103], [101, 102, 103]],
    ['also over the end of a chapter', [103, 201], [103, 201]],
    ['the longest row, without what stands alone', [101, 103, 201, 202], [103, 201, 202]],
    ['the first of two that are as long', [101, 102, 201, 202], [101, 102]],
    ['none when there is only one', [101], []],
    ['none when nothing follows', [101, 103, 202], []],
    ['none that the book doesn’t have', [301, 302], []],
  ])('are %s', (_, told, film) => {
    expect(filmOf({ sections }, told)).toEqual(film);
  });
});

describe('everyone in a row', () => {
  const puppet = (id: string, more: Partial<Actor> = {}): Actor => ({
    id,
    picture: `${id}-stand`,
    x: 10,
    h: 50,
    rod: true,
    ...more,
  });
  const stage = (...scenes: Actor[][]): Stage => ({
    scenes: Object.fromEntries(scenes.map((actors, i) => [`s${i}`, actors])),
    answer: [],
    hint: '',
    art: {},
  });

  it('has the one who was there most in the middle, and no things', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => puppet(id));
    if (!a || !b || !c) throw new Error('Three');
    const kite = puppet('kite', { rod: undefined });
    const row = inARow([stage([a, b, kite], [a, c]), stage([a, b])]);
    expect(row.map(({ id }) => id)).toEqual(['b', 'a', 'c']);
    expect(row.map(({ x }) => x)).toEqual([21, 50, 79]);
  });

  it('stands upright, on the floor', () => {
    const lying = puppet('a', { picture: 'a-low', h: 30, y: 40 });
    const [one] = inARow([stage([lying], [lying], [puppet('a')])]);
    expect(one).toMatchObject({ picture: 'a-stand', y: 18, x: 50 });
  });

  it('has five at most, and all of them fit', () => {
    const many = Array.from({ length: 8 }, (_, i) => puppet(`p${i}`));
    const row = inARow([stage(many)]);
    expect(row).toHaveLength(5);
    expect(Math.min(...row.map(({ x }) => x))).toBeGreaterThan(5);
    expect(Math.max(...row.map(({ x }) => x))).toBeLessThan(95);
    expect(inARow([stage([])])).toEqual([]);
  });
});

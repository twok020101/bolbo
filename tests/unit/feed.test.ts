import { describe, expect, it } from 'vitest';
import type { MyTelling } from '../../shared/api.ts';
import { swingOn } from '../../web/design/parts/swing.ts';
import { exists, middleOf } from '../../web/design/parts/swipe.ts';
import { nextToRead, orderOf, toFetch } from '../../web/feed.ts';

describe('the order', () => {
  it('starts with the shared one, then people they follow, then the most liked', () => {
    expect(orderOf('s', ['f', 'g'], ['a', 'b'])).toEqual(['s', 'f', 'g', 'a', 'b']);
    expect(orderOf(undefined, [], ['a', 'b'])).toEqual(['a', 'b']);
    expect(orderOf(undefined, [], [])).toEqual([]);
  });

  it('shows nothing twice', () => {
    expect(orderOf('b', ['f'], ['a', 'b', 'f', 'c'])).toEqual(['b', 'f', 'a', 'c']);
  });
});

describe('what to fetch', () => {
  const order = [...'abcdefgh'];

  it('looks two ahead, and one back for a feed that opens in the middle', () => {
    expect(toFetch(order, 0, new Set())).toEqual(['a', 'b', 'c']);
    expect(toFetch(order, 4, new Set())).toEqual(['d', 'e', 'f', 'g']);
  });

  it('leaves out what is here, and stops at the end', () => {
    expect(toFetch(order, 3, new Set('abcde'))).toEqual(['f']);
    expect(toFetch(order, 7, new Set('abcdefgh'))).toEqual([]);
    expect(toFetch(order, 8, new Set())).toEqual(['h']);
  });
});

describe('which reels exist', () => {
  const built = (at: number, middle?: number) => [...Array(10).keys()].filter((i) => exists(i, at, middle));

  it('builds the first one alone, and its neighbours when it has landed', () => {
    expect(built(4)).toEqual([4]);
    expect(built(4, 4)).toEqual([3, 4, 5]);
  });

  it('keeps the same three during a swipe', () => {
    expect(built(5, middleOf(4, 5))).toEqual([3, 4, 5]);
  });

  it('never has more than three, nor an empty one on screen, when swipes come quickly', () => {
    let middle: number | undefined;
    for (const at of [1, 2, 3, 4, 3, 2, 1, 0]) {
      middle = middleOf(middle, at);
      expect(built(at, middle)).toContain(at);
      expect(built(at, middle).length).toBeLessThanOrEqual(3);
    }
  });
});

describe('the swing of the puppets', () => {
  it('follows a swipe, stays within bounds and comes to a stop within a second', () => {
    let swing = { lean: 0, speed: 0 };
    const frame = 1 / 60;
    for (let t = 0; t < 0.3; t += frame) {
      swing = swingOn(swing, 8, frame);
      expect(Math.abs(swing.lean)).toBeLessThan(2);
    }
    expect(swing.lean).toBeGreaterThan(0.5);
    for (let t = 0; t < 1; t += frame) swing = swingOn(swing, 0, frame);
    expect(swing).toEqual({ lean: 0, speed: 0 });
  });
});

describe('what to read when the feed ends', () => {
  const told = (part: number, more: Partial<MyTelling> = {}): MyTelling => ({
    id: `${part}`,
    story: 'bade-bhai-sahab',
    part,
    audience: 'everyone',
    review: 'passed',
    hearts: 0,
    asks: 0,
    at: 0,
    ...more,
  });
  const next = (...tellings: MyTelling[]) => {
    const { story, part } = nextToRead(tellings);
    return `${story.id} ${part}`;
  };

  it('is the part after the newest one they told', () => {
    expect(next(told(2), told(1))).toBe('bade-bhai-sahab 3');
    expect(next(told(3))).toBe('bade-bhai-sahab 1');
  });

  it('is the start for someone who has told nothing, or only answered their family', () => {
    expect(next()).toBe('bade-bhai-sahab 1');
    expect(next(told(2, { replyTo: 'someone' }))).toBe('bade-bhai-sahab 1');
  });
});

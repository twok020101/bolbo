import { describe, expect, it } from 'vitest';
import type { MyTelling } from '../../shared/api.ts';
import { myFilms, newsOf, nextPart, ownStories } from '../../web/mine.ts';
import { words } from '../../web/words.ts';

const mine = (some: Partial<MyTelling>): MyTelling => ({
  id: 'a',
  story: 'bade-bhai-sahab',
  part: 1,
  audience: 'everyone',
  review: 'passed',
  hearts: 0,
  asks: 0,
  at: 0,
  ...some,
});

describe('what became of a telling', () => {
  it.each([
    ['notPosted', { audience: 'me', review: 'held' }],
    ['checking', { review: 'held' }],
    ['checking', { review: 'held', hearts: 3 }],
    ['hidden', { review: 'removed', hearts: 3 }],
    ['hidden', { audience: 'family', review: 'removed' }],
    ['told', {}],
    ['told', { audience: 'family', review: 'held' }],
    ['liked', { hearts: 1 }],
  ] as const)('is %s', (news, some) => {
    expect(newsOf(mine(some))).toBe(news);
  });
});

describe('the next part to read', () => {
  it('follows the one told last, until the story ends', () => {
    expect(nextPart([])).toEqual({ story: 'bade-bhai-sahab', part: 1 });
    expect(nextPart([mine({ part: 2 }), mine({ part: 1 })])).toEqual({ story: 'bade-bhai-sahab', part: 3 });
    expect(nextPart([mine({ part: 3 })])).toBeUndefined();
  });

  it('does not follow an answer in someone else’s family', () => {
    const answer = mine({ part: 2, replyTo: 'theirs' });
    expect(nextPart(ownStories([answer, mine({ part: 1 })]))).toMatchObject({ part: 2 });
  });
});

it('names whoever liked it, and never counts them twice', () => {
  const { liked } = words.en.me;
  expect([liked('Part 1', 0, 'Meera'), liked('Part 1', 1, 'Meera'), liked('Part 1', 3, 'Meera')]).toEqual([
    'Meera liked your Part 1',
    'Meera and 1 other liked your Part 1',
    'Meera and 3 others liked your Part 1',
  ]);
  expect([liked('Part 2', 1), liked('Part 2', 4)]).toEqual([
    'Someone liked your Part 2',
    '4 people liked your Part 2',
  ]);
  expect(words.hi.me.liked('भाग 1', 3, 'मीरा')).toBe('मीरा और 3 लोगों को आपका भाग 1 पसंद आया');
});

describe('the films that they have told', () => {
  it('are of the parts that everyone may see', () => {
    const parts = [mine({ part: 2 }), mine({ part: 1 }), mine({ part: 1, hearts: 2 })];
    expect(myFilms(parts)).toEqual([{ story: 'bade-bhai-sahab', parts: [1, 2] }]);
    const others = [
      mine({ part: 2, audience: 'family' }),
      mine({ part: 2, audience: 'me' }),
      mine({ part: 2, review: 'held' }),
      mine({ part: 2, story: 'kabuliwala' }),
      mine({ part: 3 }),
    ];
    expect(myFilms([mine({ part: 1 }), ...others])).toEqual([]);
  });
});

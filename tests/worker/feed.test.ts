import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import type { Feed, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { writeJson } from '../../worker/files.ts';
import { mix } from '../../worker/routes/feed.ts';
import { Browser, person, told } from './helpers.ts';
import { BOOK } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);

const heart = (browser: Browser, id: string) => browser.status('PUT', `/api/tellings/${id}/heart`);
const feedOf = (browser: Browser, which = '') => browser.read<Feed>(`/api/feed${which}`);

describe('mix', () => {
  // Liked in the order a, b, c…, and told in the opposite order, so the newest is the least liked.
  const rows = (seen: string) =>
    [...'abcdefghij'].map((id, i) => ({ id, seen: Number(seen.includes(id)), top: i + 1, new: 10 - i }));

  it('puts the newest unseen one in every 4th place', () => {
    expect(mix(rows('')).join('')).toBe('abcjdefigh');
    expect(mix(rows('ji')).join('')).toBe('abchdefgij');
  });

  it('goes by hearts alone once everything has been seen', () => {
    expect(mix(rows('abcdefghij')).join('')).toBe('abcdefghij');
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ id: `${i}`, seen: 0, top: i + 1, new: i + 1 }));
    expect(new Set(mix(many)).size).toBe(200);
    expect(mix([])).toEqual([]);
  });
});

it('sends the order, and the first 5 ready to play', async () => {
  const [fan, viewer] = await Promise.all([person('राजू'), person()]);
  const ids: string[] = [];
  for (let at = 1; at <= 7; at++) ids.push(await told(await person('मीरा'), { audience: 'everyone', at }));
  const [oldest, second, , , , , newest] = ids;
  await told(await person('मीरा'), { audience: 'everyone', review: 'held' });
  await Promise.all([heart(fan, oldest ?? ''), heart(viewer, oldest ?? ''), heart(fan, second ?? '')]);

  const feed = await feedOf(viewer);
  expect(feed.ids).toHaveLength(7);
  expect(feed.ids.slice(0, 3)).toEqual([oldest, second, newest]);
  expect(feed.first.map((view) => view.telling.id)).toEqual(feed.ids.slice(0, 5));
  expect(feed.first[0]).toMatchObject({ hearted: true, hearts: 2, mine: false });
  expect(feed.first[1]).toMatchObject({ hearted: false, telling: { by: 'मीरा' } });
  expect(feed.first[1]).not.toHaveProperty('hearts');
  expect(feed.first[1]?.telling.audio.url).toBe(`/api/media/${second}/voice`);
});

it('counts a heart once, and takes it back', async () => {
  const [teller, fan] = await Promise.all([person('मीरा'), person('राजू')]);
  const id = await told(teller, { audience: 'everyone' });
  await Promise.all([heart(fan, id), heart(fan, id), heart(fan, id)]);
  await fan.send('PUT', `/api/tellings/${id}/ask`);
  expect(await heart(teller, id)).toBe(404);
  const mine = (await teller.read<Me>('/api/me')).tellings;
  expect(mine).toEqual([expect.objectContaining({ id, hearts: 1, asks: 1, fan: 'राजू' })]);
  expect(await (await fan.send('DELETE', `/api/tellings/${id}/heart`)).json()).toEqual({});
  const view = await fan.read<TellingView>(`/api/tellings/${id}`);
  expect(view).toMatchObject({ hearted: false, asked: true });
});

it('turns the word into the drawing once it is there', async () => {
  const teller = await person('मीरा');
  const word = await told(teller, { thing: { said: 'पतंग', state: 'word' } });
  const ready = await told(teller, { thing: { said: 'पतंग', state: 'ready' } });
  const thing = async (id: string) => (await teller.read<TellingView>(`/api/tellings/${id}`)).telling.thing;
  expect(await thing(word)).toEqual({ said: 'पतंग', state: 'word' });
  expect(await thing(ready)).toEqual({ said: 'पतंग', state: 'ready', picture: `/api/media/${ready}/picture` });
});

it("shows a teller's own characters once they are drawn", async () => {
  const teller = await person('मीरा');
  const id = await told(teller, { look: { mood: 'funny', size: {} } });
  const look = async () => (await teller.read<TellingView>(`/api/tellings/${id}`)).telling.look;
  expect(await look()).toEqual({ mood: 'funny', size: {} });
  await writeJson(env.MEDIA, id, 'cast', ['boy']);
  expect(await look()).toEqual({ mood: 'funny', size: {}, cast: { boy: `/api/media/${id}/cast-boy` } });
});

describe('of each teller and book, the feed holds', () => {
  const inFeed = async (browser: Browser, ids: string[]) => {
    const feed = await feedOf(browser);
    return feed.ids.filter((id) => ids.includes(id));
  };
  const section = (teller: Browser, part: number, at = 1) =>
    told(teller, { audience: 'everyone', story: BOOK.id, part, at });

  it('one telling: the earliest section, or the earliest that this person has not seen', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    // Told in another order than they are read.
    const last = await section(teller, 201, 1);
    const first = await section(teller, 101, 2);
    const second = await section(teller, 102, 3);
    const other = await told(teller, { audience: 'everyone', part: 2, at: 4 });
    const all = [first, second, last, other];
    expect(new Set(await inFeed(new Browser(), all))).toEqual(new Set([first, other]));
    await heart(viewer, first);
    expect(new Set(await inFeed(viewer, all))).toEqual(new Set([second, other]));
    await viewer.send('PUT', `/api/tellings/${second}/ask`);
    expect(new Set(await inFeed(viewer, all))).toEqual(new Set([last, other]));
    // Nobody else's feed has changed.
    expect(new Set(await inFeed(await person(), all))).toEqual(new Set([first, other]));
    // With nothing new left, the earliest stays, so that the feed never runs empty.
    await Promise.all([heart(viewer, last), heart(viewer, other)]);
    expect(new Set(await inFeed(viewer, all))).toEqual(new Set([first, other]));
    expect(new Set(await inFeed(teller, all))).toEqual(new Set([first, other]));
  });

  it('the newest of two tellings of the same section, and neither once one was seen', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const before = await section(teller, 101, 1);
    const better = await section(teller, 101, 2);
    const next = await section(teller, 102, 3);
    const all = [before, better, next];
    expect(await inFeed(viewer, all)).toEqual([better]);
    await heart(viewer, better);
    expect(await inFeed(viewer, all)).toEqual([next]);
  });

  it('nothing that not everyone may see', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const family = await told(teller, { audience: 'family', story: BOOK.id, part: 101 });
    const held = await told(teller, { audience: 'everyone', review: 'held', story: BOOK.id, part: 102 });
    const open = await section(teller, 201);
    expect(await inFeed(viewer, [family, held, open])).toEqual([open]);
  });
});

it('carries on only with the very next section of the book, into the next chapter too', async () => {
  const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
  const tell = (part: number, at = 1) => told(teller, { audience: 'everyone', story: BOOK.id, part, at });
  const next = async (id: string) => (await viewer.read<TellingView>(`/api/tellings/${id}`)).next;
  const first = await tell(101);
  const last = await tell(201);
  // Section 102 is missing in between.
  expect(await next(first)).toBeUndefined();
  await told(teller, { audience: 'family', story: BOOK.id, part: 102, at: 9 });
  expect(await next(first)).toBeUndefined();
  await tell(102, 1);
  const newer = await tell(102, 2);
  expect(await next(first)).toBe(newer);
  expect(await next(newer)).toBe(last);
  expect(await next(last)).toBeUndefined();
});

it('brings the next parts of the people you follow, until you have met them', async () => {
  const [teller, other, viewer] = await Promise.all([person('मीरा'), person('राजू'), person()]);
  const first = await told(teller, { audience: 'everyone' });
  const next = async () => (await viewer.read<TellingView>(`/api/tellings/${first}`)).next;
  expect(await next()).toBeUndefined();
  const second = await told(teller, { audience: 'everyone', part: 2, at: 1 });
  const third = await told(teller, { audience: 'everyone', part: 3, at: 2 });
  await told(teller, { audience: 'family', part: 2, at: 3 });
  // The first that this one has told everyone, so it isn't the next of anything.
  await told(other, { audience: 'everyone', part: 2 });
  expect(await viewer.status('PUT', `/api/people/${other.id}/follow`)).toBe(204);
  expect(await next()).toBe(second);
  expect((await feedOf(viewer, '/following')).ids).toEqual([]);

  expect(await viewer.status('PUT', `/api/people/${teller.id}/follow`)).toBe(204);
  expect((await feedOf(viewer, '/following')).ids).toEqual([second]);
  await heart(viewer, second);
  expect((await feedOf(viewer, '/following')).ids).toEqual([third]);
  const ofBook = [101, 102, 201].map((part, at) =>
    told(other, { audience: 'everyone', story: BOOK.id, part, at: 5 + at }),
  );
  const [, nextOfBook] = await Promise.all(ofBook);
  // Newest first, and one for each teller and book.
  expect((await feedOf(viewer, '/following')).ids).toEqual([nextOfBook, third]);

  const page = await viewer.read<PersonPage>(`/api/people/${teller.id}`);
  expect(page).toMatchObject({ teller: { id: teller.id, name: 'मीरा' }, followed: true });
  expect(page.tellings.map((view) => view.telling.id)).toEqual([first, third, second]);
  await viewer.send('DELETE', `/api/people/${teller.id}/follow`);
  await viewer.send('DELETE', `/api/people/${other.id}/follow`);
  expect((await feedOf(viewer, '/following')).ids).toEqual([]);
  expect(await new Browser().status('GET', '/api/feed/following')).toBe(404);
});

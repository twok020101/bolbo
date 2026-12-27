import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import type { Feed, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { writeJson } from '../../worker/files.ts';
import { Browser, joinFamily, person, told } from './helpers.ts';
import { BOOK } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);

const heart = (browser: Browser, id: string) => browser.status('PUT', `/api/tellings/${id}/heart`);
/** As their phone tells it when the reel leaves the screen. */
const watch = (browser: Browser, id: string, heard = 9000, followed = false) =>
  browser.status('PUT', `/api/tellings/${id}/watched`, { json: { heard, followed } });
const feedOf = (browser: Browser, which = '') => browser.read<Feed>(`/api/feed${which}`);

it('sends the order, and the first 5 ready to play', async () => {
  const [fan, viewer] = await Promise.all([person('राजू'), person()]);
  const ids: string[] = [];
  const longAgo = Date.now() - 1000 * 3600_000;
  for (let i = 1; i <= 7; i++) {
    ids.push(await told(await person('मीरा'), { audience: 'everyone', at: longAgo + i }));
  }
  const [oldest = '', second = ''] = ids;
  await told(await person('मीरा'), { audience: 'everyone', review: 'held' });
  await Promise.all([watch(fan, oldest), watch(fan, second), heart(fan, oldest)]);

  const feed = await feedOf(viewer);
  expect(feed.ids).toHaveLength(7);
  // Then those that nobody knows, the newest first.
  expect(feed.ids).toEqual([oldest, second, ...ids.slice(2).reverse()]);
  expect(feed.first.map((view) => view.telling.id)).toEqual(feed.ids.slice(0, 5));
  expect(feed.first[0]).toMatchObject({ hearted: false, mine: false });
  expect(feed.first[0]).not.toHaveProperty('hearts');
  expect(feed.first[1]?.telling).toMatchObject({ by: 'मीरा', audio: { url: `/api/media/${second}/voice` } });

  // What they have liked comes last for them, with its count.
  await heart(viewer, oldest);
  const later = await feedOf(viewer);
  expect(later.ids.at(-1)).toBe(oldest);
  const view = await viewer.read<TellingView>(`/api/tellings/${oldest}`);
  expect(view).toMatchObject({ hearted: true, hearts: 2 });
});

describe('how far people watch', () => {
  const rows = async (id: string) => {
    const sql = 'SELECT person_id AS who, heard, followed FROM watched WHERE telling_id=?1';
    return (await env.DB.prepare(sql).bind(id).all<{ who: string; heard: number; followed: number }>())
      .results;
  };

  it('is kept once for each person, with the furthest they got, and never more than there is', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    expect(await watch(viewer, id, 5000)).toBe(204);
    await watch(viewer, id, 2000);
    expect(await rows(id)).toEqual([{ who: viewer.id, heard: 5000, followed: 0 }]);
    await watch(viewer, id, 600_000);
    expect(await rows(id)).toEqual([{ who: viewer.id, heard: 9000, followed: 0 }]);
  });

  it('counts a follow only if there is one', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    await watch(viewer, id, 5000, true);
    expect((await rows(id))[0]?.followed).toBe(0);
    await viewer.send('PUT', `/api/people/${teller.id}/follow`);
    await watch(viewer, id, 5000, true);
    await watch(viewer, id, 5000);
    expect((await rows(id))[0]?.followed).toBe(1);
  });

  it('is nobody’s business for their own, for a family’s and for what waits', async () => {
    const [teller, relative] = await Promise.all([person('मीरा'), person('दादी')]);
    await joinFamily(teller, relative);
    const open = await told(teller, { audience: 'everyone' });
    const family = await told(teller, { audience: 'family' });
    const held = await told(teller, { audience: 'everyone', review: 'held' });
    await Promise.all([watch(teller, open), watch(relative, family), watch(relative, held)]);
    // Someone without a cookie.
    expect(await watch(new Browser(), open)).toBe(204);
    expect(await Promise.all([open, family, held].map(rows))).toEqual([[], [], []]);
    expect(await relative.status('PUT', `/api/tellings/${open}/watched`, { json: { heard: -1 } })).toBe(400);
  });

  it('moves a telling up when they finish it, and down when they leave at once', async () => {
    const [good, bad, plain] = await Promise.all(
      [1, 2, 3].map(async (at) => told(await person('मीरा'), { audience: 'everyone', at })),
    );
    for (const heard of [9000, 8000]) await watch(await person(), good ?? '', heard);
    for (const heard of [500, 2900]) await watch(await person(), bad ?? '', heard);
    const { ids } = await feedOf(new Browser());
    expect(ids.filter((id) => [good, bad, plain].includes(id))).toEqual([good, plain, bad]);
  });

  it('goes with the telling', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    await watch(viewer, id);
    await teller.send('DELETE', `/api/tellings/${id}`);
    expect(await rows(id)).toEqual([]);
  });
});

it('no longer shows them what they reported, even if the owner approved it', async () => {
  const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
  const id = await told(teller, { audience: 'everyone', review: 'approved' });
  await viewer.send('PUT', `/api/tellings/${id}/report`);
  expect((await feedOf(viewer)).ids).not.toContain(id);
  expect((await feedOf(new Browser())).ids).toContain(id);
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

describe('of each teller and book', () => {
  const inFeed = async (browser: Browser, ids: string[]) =>
    (await feedOf(browser)).ids.filter((id) => ids.includes(id));
  const section = (teller: Browser, part: number, at = 1) =>
    told(teller, { audience: 'everyone', story: BOOK.id, part, at });

  it('the sections come in the order they are read, and those that this person knows last', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    // Told in another order.
    const last = await section(teller, 201, 1);
    const first = await section(teller, 101, 2);
    const second = await section(teller, 102, 3);
    const all = [first, second, last];
    expect(await inFeed(new Browser(), all)).toEqual([first, second, last]);
    await watch(viewer, first);
    expect(await inFeed(viewer, all)).toEqual([second, last, first]);
    await viewer.send('PUT', `/api/tellings/${second}/ask`);
    expect((await inFeed(viewer, all))[0]).toBe(last);
    // Nobody else's feed has changed, and the teller knows them all.
    expect(await inFeed(await person(), all)).toEqual([first, second, last]);
    expect(new Set(await inFeed(teller, all))).toEqual(new Set(all));
  });

  it('only the newest of two tellings of the same section comes, and both are known once one is', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const before = await section(teller, 101, 1);
    const better = await section(teller, 101, 2);
    const next = await section(teller, 102, 3);
    const all = [before, better, next];
    expect(await inFeed(viewer, all)).toEqual([better, next]);
    await watch(viewer, before);
    expect(await inFeed(viewer, all)).toEqual([next, better]);
  });

  it('nothing comes that not everyone may see', async () => {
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
  await watch(viewer, second);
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
  expect(await feedOf(new Browser(), '/following')).toEqual({ ids: [], first: [] });
});

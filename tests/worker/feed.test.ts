import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { Feed, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { writeJson } from '../../worker/files.ts';
import { mix } from '../../worker/routes/feed.ts';
import { Browser, person, told } from './helpers.ts';

const heart = (browser: Browser, id: string) => browser.status('PUT', `/api/tellings/${id}/heart`);
const feedOf = (browser: Browser, which = '') => browser.read<Feed>(`/api/feed${which}`);

describe('mix', () => {
  // Liked in the order a, b, c…, and told in the opposite order, so the newest is the least liked.
  const rows = [...'abcdefghij'].map((id, i) => ({ id, top: i + 1, new: 10 - i }));

  it('puts the newest unseen one in every 4th place', () => {
    expect(mix(rows, new Set()).join('')).toBe('abcjdefigh');
    expect(mix(rows, new Set('ji')).join('')).toBe('abchdefgij');
  });

  it('goes by hearts alone once everything has been seen', () => {
    expect(mix(rows, new Set('abcdefghij')).join('')).toBe('abcdefghij');
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ id: `${i}`, top: i + 1, new: i + 1 }));
    expect(new Set(mix(many, new Set())).size).toBe(200);
    expect(mix([], new Set())).toEqual([]);
  });
});

it('sends the order, and the first 5 ready to play', async () => {
  const [teller, fan, viewer] = await Promise.all([person('मीरा'), person('राजू'), person()]);
  const ids: string[] = [];
  for (let at = 1; at <= 7; at++) ids.push(await told(teller, { audience: 'everyone', at }));
  const [oldest, second, , , , , newest] = ids;
  await told(teller, { audience: 'everyone', part: 2 });
  await told(teller, { audience: 'everyone', review: 'held' });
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

it('brings the next parts of the people you follow, until you have met them', async () => {
  const [teller, other, viewer] = await Promise.all([person('मीरा'), person('राजू'), person()]);
  const first = await told(teller, { audience: 'everyone' });
  const next = async () => (await viewer.read<TellingView>(`/api/tellings/${first}`)).next;
  expect(await next()).toBeUndefined();
  const second = await told(teller, { audience: 'everyone', part: 2, at: 1 });
  const third = await told(teller, { audience: 'everyone', part: 3, at: 2 });
  await told(teller, { audience: 'family', part: 2, at: 3 });
  await told(other, { audience: 'everyone', part: 2 });
  expect(await next()).toBe(second);
  expect((await feedOf(viewer, '/following')).ids).toEqual([]);

  expect(await viewer.status('PUT', `/api/people/${teller.id}/follow`)).toBe(204);
  expect((await feedOf(viewer, '/following')).ids).toEqual([third, second]);
  await heart(viewer, third);
  expect((await feedOf(viewer, '/following')).ids).toEqual([second]);

  const page = await viewer.read<PersonPage>(`/api/people/${teller.id}`);
  expect(page).toMatchObject({ teller: { id: teller.id, name: 'मीरा' }, followed: true });
  expect(page.tellings.map((view) => view.telling.id)).toEqual([first, third, second]);
  await viewer.send('DELETE', `/api/people/${teller.id}/follow`);
  expect((await feedOf(viewer, '/following')).ids).toEqual([]);
  expect(await new Browser().status('GET', '/api/feed/following')).toBe(404);
});

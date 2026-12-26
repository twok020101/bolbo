import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import type { Feed, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { Browser, person, told } from './helpers.ts';

const headers = { 'x-admin-key': 'test-admin' };
const become = (browser: Browser, ai: string, name: string) =>
  browser.status('PUT', `/api/admin/tellers/${ai}`, { headers, json: { name } });
const meOf = (browser: Browser) => browser.read<Me>('/api/me');

it('lets only the owner speak as an AI storyteller', async () => {
  const stranger = new Browser();
  const json = { name: 'Zoya' };
  expect(await stranger.status('PUT', '/api/admin/tellers/zoya', { json })).toBe(404);
  expect(stranger.cookie).toBe('');
  expect(await become(stranger, 'No One', 'Zoya')).toBe(404);
});

it('finds the same storyteller again, with their first name, and shuts out the old cookie', async () => {
  const [first, second] = [new Browser(), new Browser()];
  expect(await become(first, 'zoya', 'ज़ोया')).toBe(204);
  const { id } = await meOf(first);
  expect(await become(second, 'zoya', 'Somebody else')).toBe(204);
  expect(await meOf(second)).toMatchObject({ id, name: 'ज़ोया' });
  expect(await first.status('GET', '/api/me')).toBe(404);
  const pot = await env.DB.prepare('SELECT pot FROM people WHERE id=?1').bind(id).first('pot');
  expect(pot).toBe('testing');
});

it('says wherever their name is that they are AI, and never of a person', async () => {
  const [zoya, meera, viewer] = [new Browser(), await person('मीरा'), await person()];
  await become(zoya, 'zoya', 'ज़ोया');
  zoya.id = (await meOf(zoya)).id;
  const made = await told(zoya, { audience: 'everyone' });
  const real = await told(meera, { audience: 'everyone' });

  const { first } = await viewer.read<Feed>('/api/feed');
  const isAi = (id: string) => first.find(({ telling }) => telling.id === id)?.teller.ai;
  expect([isAi(made), isAi(real)]).toEqual([true, undefined]);
  expect((await viewer.read<TellingView>(`/api/tellings/${made}`)).teller.ai).toBe(true);
  expect((await viewer.read<PersonPage>(`/api/people/${zoya.id}`)).teller.ai).toBe(true);
  expect((await viewer.read<PersonPage>(`/api/people/${meera.id}`)).teller.ai).toBeUndefined();
});

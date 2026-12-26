import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';
import type { Feed, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { LIKENESS } from '../../shared/consent.ts';
import { LANGUAGES } from '../../shared/languages.ts';
import { spread } from '../../worker/make/sentences.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { silence } from '../silence.ts';
import { Browser, person, told } from './helpers.ts';

const headers = { 'x-admin-key': 'test-admin' };
const become = (browser: Browser, ai: string, name: string) =>
  browser.status('PUT', `/api/admin/tellers/${ai}`, { headers, json: { name, voice: 'zoya_hi_test' } });
const meOf = (browser: Browser) => browser.read<Me>('/api/me');

it('lets only the owner speak as an AI storyteller', async () => {
  const stranger = new Browser();
  const json = { name: 'Zoya', voice: 'zoya_hi_test' };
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

describe('an AI storyteller in another language', () => {
  afterEach(() => trouble.clear());

  const secs = 20;
  const said = {
    words: [
      ...spread('तो दो भाई थे, और दोनों साथ रहते थे।', 0, 9),
      ...spread('छोटा मौका मिलते ही भाग जाता।', 10, 19),
    ],
    lines: [{ from: 0, to: 14, scene: 'book' }],
  };
  const allow = (browser: Browser, id: string) =>
    browser.status('PUT', `/api/tellings/${id}/likeness`, { json: { version: LIKENESS } });

  async function posted(audio = { secs, voice: 'bolbo' as const }) {
    const zoya = new Browser();
    await become(zoya, 'zoya', 'ज़ोया');
    zoya.id = (await meOf(zoya)).id;
    const id = await told(zoya, { audience: 'everyone', said, audio, mp3: silence(secs) });
    expect(await allow(zoya, id)).toBe(204);
    return id;
  }

  it('speaks every language we have, for as long as the original', async () => {
    await env.DB.prepare(`UPDATE pots SET day_cap=100000, total_cap=100000`).run();
    // Nothing of a person's voice is copied for it.
    trouble.set('clone', 'refused');
    const id = await posted();
    for (const lang of Object.keys(LANGUAGES).filter((lang) => lang !== 'hi')) {
      const viewer = new Browser();
      expect([lang, await viewer.status('POST', `/api/tellings/${id}/voices/${lang}`)]).toEqual([lang, 204]);
      const reply = await viewer.send('GET', `/api/media/${id}/voice-${lang}`);
      expect(mp3Seconds(new Uint8Array(await reply.arrayBuffer()))).toBeCloseTo(secs, 0);
    }
  });

  it('is not something that a person who typed can have', async () => {
    const meera = await person('मीरा');
    const id = await told(meera, { audience: 'everyone', said, audio: { secs, voice: 'bolbo' } });
    expect(await allow(meera, id)).toBe(400);
  });
});

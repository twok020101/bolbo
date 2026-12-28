import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';
import type { Feed, Heard, Me, PersonPage, TellingView } from '../../shared/api.ts';
import { CONSENT, LIKENESS } from '../../shared/consent.ts';
import { LANGUAGES } from '../../shared/languages.ts';
import type { Subtitles } from '../../shared/telling.ts';
import { spread, textOf } from '../../worker/make/sentences.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { silence } from '../silence.ts';
import { Browser, filesOf, person, told } from './helpers.ts';
import { spent } from './teller.ts';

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
  expect(await meOf(first)).toBeNull();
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

  it('is paid for by what was said, and once more where it had to be faster', async () => {
    const used = () => spent('sarvam:voices');
    const id = await posted();
    const before = await used();
    expect(await new Browser().status('POST', `/api/tellings/${id}/voices/en`)).toBe(204);
    const { words } = await new Browser().read<Subtitles>(`/api/tellings/${id}/subtitles/en`);
    const once = textOf(words).length / 4;
    expect((await used()) - before).toBeGreaterThanOrEqual(Math.floor(once));
    expect((await used()) - before).toBeLessThan(once * 2);
  });

  it('is not something that a person who typed can have', async () => {
    const meera = await person('मीरा');
    const id = await told(meera, { audience: 'everyone', said, audio: { secs, voice: 'bolbo' } });
    expect(await allow(meera, id)).toBe(400);
  });
});

describe('the words of a script', () => {
  const said = {
    words: [
      ...spread('ek ladka tha', 0, 3),
      ...spread('uski patang udi', 4, 7),
      ...spread('meri patang', 8, 10),
    ],
    lines: [
      { from: 0, to: 2, scene: 'book' },
      { from: 3, to: 5, scene: 'field' },
      { from: 6, to: 7, scene: 'answer' },
    ],
  };
  const right = [
    ...spread('एक लड़का था।', 0, 3),
    ...spread('उसकी लाल पतंग उड़ी!', 4, 7),
    ...spread('मेरी पतंग।', 8, 10),
  ];
  const correct = (browser: Browser, id: string, words = right) =>
    browser.status('PUT', `/api/tellings/${id}/words`, { json: { words } });
  const asAi = async () => {
    const zoya = new Browser();
    await become(zoya, 'zoya', 'ज़ोया');
    zoya.id = (await meOf(zoya)).id;
    return zoya;
  };

  it('replace what was heard, for the same scenes, and what was made from that is made again', async () => {
    const zoya = await asAi();
    const id = await told(zoya, { audience: 'everyone', said });
    const english = `/api/tellings/${id}/subtitles/en`;
    const before = await (await zoya.send('POST', english)).json();

    expect(await correct(zoya, id)).toBe(204);
    const { telling } = await zoya.read<TellingView>(`/api/tellings/${id}`);
    expect(telling.words.map(({ w }) => w)).toEqual(right.map(({ w }) => w));
    expect(telling.lines).toEqual([
      { from: 0, to: 2, scene: 'book' },
      { from: 3, to: 6, scene: 'field' },
      { from: 7, to: 8, scene: 'answer' },
    ]);
    expect((await filesOf(id)).filter((name) => name.includes('subtitles'))).toEqual([]);
    // On the same day too.
    const after = await zoya.send('POST', english);
    expect(after.status).toBe(200);
    expect(await after.json()).not.toEqual(before);
  });

  it('are there before the scenes are matched', async () => {
    const zoya = await asAi();
    const id = crypto.randomUUID();
    const start = { id, story: 'bade-bhai-sahab', part: 1, consent: CONSENT };
    await zoya.send('POST', '/api/tellings', { json: start });
    const piece = `/api/tellings/${id}/pieces/0`;
    expect(await zoya.status('PUT', `${piece}/words`, { json: { words: right } })).toBe(404);
    const sound = { body: silence(10), headers: { 'content-type': 'audio/mpeg' } };
    const heard: Heard = await (await zoya.send('PUT', `${piece}?at=0`, sound)).json();
    expect(await zoya.status('PUT', `${piece}/words`, { json: { words: right } })).toBe(204);
    const saved: Heard = await (await zoya.send('PUT', `${piece}?at=0`, sound)).json();
    expect(saved).toEqual({ ...heard, words: right });
  });

  it('are nothing that a person can send, or that leaves a scene without words', async () => {
    const meera = await person('मीरा');
    const hers = await told(meera, { audience: 'everyone', said });
    expect(await correct(meera, hers)).toBe(404);
    const zoya = await asAi();
    expect(await correct(zoya, hers)).toBe(404);
    const id = await told(zoya, { audience: 'everyone', said });
    expect(await correct(zoya, id, right.slice(0, 2))).toBe(400);
    expect((await zoya.read<TellingView>(`/api/tellings/${id}`)).telling.words).toEqual(said.words);
  });

  describe('in another language', () => {
    const better = async (
      browser: Browser,
      id: string,
      changes: { now: string; better: string }[],
      lang = 'en',
    ) => browser.status('PUT', `/api/tellings/${id}/subtitles/${lang}`, { json: { changes } });
    const read = (browser: Browser, id: string) =>
      browser.read<Subtitles>(`/api/tellings/${id}/subtitles/en`);
    const textIn = ({ words, lines }: Subtitles) =>
      lines.map(({ from, to }) => textOf(words.slice(from, to + 1)));

    it('can be put right where they stand, and the voice that says the old ones goes', async () => {
      const zoya = await asAi();
      const id = await told(zoya, { audience: 'everyone', said });
      await zoya.send('PUT', `/api/tellings/${id}/likeness`, { json: { version: LIKENESS } });
      for (const lang of ['en', 'ta'])
        expect(await zoya.status('POST', `/api/tellings/${id}/voices/${lang}`)).toBe(204);
      const before = await read(zoya, id);
      const [first = '', second = '', third = ''] = textIn(before);

      const change = { now: second, better: `${second} And it was red.` };
      expect(await better(zoya, id, [change, { now: first, better: 'Once.' }])).toBe(204);
      const after = await read(zoya, id);
      expect(textIn(after)).toEqual(['Once.', change.better, third]);
      // In the same time as before.
      const timesOf = ({ words, lines }: Subtitles) =>
        lines.map(({ from, to }) => [words[from]?.s, words[to]?.e]);
      expect(timesOf(after)).toEqual(timesOf(before));
      const voices = async () => (await filesOf(id)).flatMap((name) => /voice-(\w+)/.exec(name)?.[1] ?? []);
      expect(await voices()).toEqual(['ta']);
      // On the same day too.
      expect(await zoya.status('POST', `/api/tellings/${id}/voices/en`)).toBe(204);
      expect(await voices()).toEqual(['en', 'ta']);
    });

    it('stay as they are when the old words are not there, or are in two scenes', async () => {
      const [zoya, meera] = [await asAi(), await person('मीरा')];
      const id = await told(zoya, { audience: 'everyone', said });
      const change = { now: 'Nobody said this.', better: 'Nor this.' };
      expect(await better(zoya, id, [change])).toBe(404);
      await zoya.send('POST', `/api/tellings/${id}/subtitles/en`);
      const before = await read(zoya, id);
      const [first = '', second = ''] = textIn(before);
      expect(await better(zoya, id, [{ now: first, better: 'Once.' }, change])).toBe(400);
      expect(await better(zoya, id, [{ now: `${first} ${second}`, better: 'Once.' }])).toBe(400);
      expect(await better(zoya, id, [{ now: first, better: 'Once.' }], 'xx')).toBe(400);
      expect(await better(meera, id, [{ now: first, better: 'Once.' }])).toBe(404);
      expect(await read(zoya, id)).toEqual(before);
    });
  });
});

import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Refusal, TellingView } from '../../shared/api.ts';
import { LIKENESS, TRANSLATED_SINCE } from '../../shared/consent.ts';
import { owned } from '../../worker/db/tellings.ts';
import type { Bindings } from '../../worker/env.ts';
import { breathsOf, makeVoice } from '../../worker/make/likeness.ts';
import { spread } from '../../worker/make/sentences.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { silence } from '../silence.ts';
import { Browser, filesOf, person, told } from './helpers.ts';

/** A telling in another language, in a voice like its teller's. Only if they allow it, and for as long as they do. */

const said = {
  words: [
    ...spread('तो दो भाई थे।', 0.5, 2),
    ...spread('बड़ा वाला हमेशा किताब लेकर बैठा रहता था।', 2, 7),
    ...spread('छोटा मौका मिलते ही भाग जाता।', 7.5, 11),
  ],
  lines: [
    { from: 0, to: 11, scene: 'book' },
    { from: 12, to: 17, scene: 'field' },
  ],
};

const paidFrom = (pot: string) =>
  env.DB.prepare('SELECT total_used FROM pots WHERE id=?1').bind(`sarvam:${pot}`).first<number>('total_used');
const allow = (browser: Browser, id: string, version = LIKENESS) =>
  browser.status('PUT', `/api/tellings/${id}/likeness`, { json: { version } });
const make = (browser: Browser, id: string, lang = 'en') =>
  browser.send('POST', `/api/tellings/${id}/voices/${lang}`);
const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];
const listen = (browser: Browser, id: string, lang = 'en') =>
  browser.send('GET', `/api/media/${id}/voice-${lang}`);
const made = async (id: string) => (await filesOf(id)).filter((name) => /voice-/.test(name));

let teller: Browser;
beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
  teller = await person('मीरा');
});
afterEach(() => trouble.clear());

const posted = (options: Parameters<typeof told>[1] = {}) =>
  told(teller, { audience: 'everyone', said, audio: { secs: 12 }, mp3: silence(12), ...options });

async function allowed() {
  const id = await posted();
  expect(await allow(teller, id)).toBe(204);
  return id;
}

describe('a voice like the teller’s', () => {
  it('does not exist until they allow it, and then only they can say so', async () => {
    const id = await posted();
    const viewer = await person();
    expect((await viewer.read<TellingView>(`/api/tellings/${id}`)).likeness).toBe(false);
    expect(await why(await make(viewer, id))).toEqual([404, 'gone']);
    expect(await allow(viewer, id)).toBe(404);
    expect(await allow(new Browser(), id)).toBe(404);
    expect(await allow(teller, id, LIKENESS + 1)).toBe(400);
    expect(await paidFrom('voices')).toBe(0);
    expect(await allow(teller, id)).toBe(204);
    expect((await viewer.read<TellingView>(`/api/tellings/${id}`)).likeness).toBe(true);
  });

  it('lasts as long as the original, is made and paid for once, and gives nobody a cookie', async () => {
    const id = await allowed();
    const [viewer, other] = [new Browser(), new Browser()];
    expect((await listen(viewer, id)).status).toBe(404);
    const replies = await Promise.all([make(viewer, id), make(other, id)]);
    expect(replies.map(({ status }) => status)).toEqual([204, 204]);
    const paid = await paidFrom('voices');
    expect(paid).toBeGreaterThan(0);
    expect((await make(viewer, id)).status).toBe(204);
    expect(await paidFrom('voices')).toBe(paid);
    expect(await paidFrom('public')).toBe(0);
    expect(viewer.cookie).toBe('');

    const reply = await listen(viewer, id);
    expect(reply.headers.get('content-type')).toBe('audio/mpeg');
    expect(mp3Seconds(new Uint8Array(await reply.arrayBuffer()))).toBeCloseTo(12, 0);
    // The real one is still there.
    expect(await viewer.status('GET', `/api/media/${id}/voice`)).toBe(200);
  });

  it('is deleted when they take it back, and can be made again when they allow it again', async () => {
    const id = await allowed();
    await make(teller, id);
    expect(await made(id)).toHaveLength(1);
    expect(await allow(teller, id, 0)).toBe(204);
    expect(await made(id)).toEqual([]);
    expect((await listen(teller, id)).status).toBe(404);
    expect(await why(await make(teller, id))).toEqual([404, 'gone']);
    expect(await allow(teller, id)).toBe(204);
    expect((await make(teller, id)).status).toBe(204);
    expect((await listen(teller, id)).status).toBe(200);
  });

  /** Makes it with a bucket where they change their mind just before a file of this name is written. */
  async function makeWhile(id: string, name: string, change: () => Promise<number>) {
    const row = await owned(env.DB, teller.id, id);
    if (!row) throw new Error('No telling');
    const read: string[] = [];
    const MEDIA = new Proxy(env.MEDIA, {
      get(media, does) {
        if (does === 'get')
          return (key: string) => {
            read.push(key);
            return media.get(key);
          };
        if (does === 'put')
          return async (key: string, ...rest: [ArrayBuffer]) => {
            if (key.includes(name)) expect(await change()).toBe(204);
            return media.put(key, ...rest);
          };
        return Reflect.get(media, does).bind(media);
      },
    });
    await makeVoice({ ...env, MEDIA } satisfies Bindings, row, 'en').catch(() => undefined);
    return read;
  }

  it.each([
    ['taken back', (id: string) => allow(teller, id, 0)],
    ['deleted', (id: string) => teller.status('DELETE', `/api/tellings/${id}`)],
  ])('leaves nothing behind when it is %s while it is being made', async (_, stop) => {
    const id = await allowed();
    await makeWhile(id, 'voice-', () => stop(id));
    expect(await paidFrom('voices')).toBeGreaterThan(0);
    expect(await made(id)).toEqual([]);
  });

  it('sends nothing of their voice when they take it back while the captions are made', async () => {
    const id = await allowed();
    const read = await makeWhile(id, 'subtitles-', () => allow(teller, id, 0));
    expect(read.filter((key) => key.endsWith('voice.mp3'))).toEqual([]);
    expect(await paidFrom('voices')).toBe(0);
  });

  it('can always be taken back, also from a network with many hearts', async () => {
    const id = await allowed();
    let status = 0;
    // 60 a minute, counted by the clock: a new minute can begin in the middle of them.
    for (let i = 0; i <= 120 && status !== 429; i++) {
      status = await teller.status('PUT', `/api/tellings/${id}/heart`);
    }
    expect(status).toBe(429);
    expect(await allow(teller, id, 0)).toBe(204);
  });

  it('is asked for again by every phone, because it may be taken back', async () => {
    const id = await allowed();
    await make(teller, id);
    const kept = async (name: string) =>
      (await teller.send('GET', `/api/media/${id}/${name}`)).headers.get('cache-control');
    expect(await kept('voice-en')).toBe('private, no-cache');
    expect(await kept('voice')).toBe('private, max-age=300');
  });

  it('keeps to the times of the original when it has more to say than time', async () => {
    const many = 'ना '.repeat(60).trim();
    const words = [0, 9, 18].flatMap((at) => spread(`${many}।`, at, at + 8.5));
    const lines = [{ from: 0, to: words.length - 1, scene: 'book' }];
    const id = await posted({ said: { words, lines }, audio: { secs: 30 }, mp3: silence(30) });
    await allow(teller, id);
    expect((await make(teller, id)).status).toBe(204);
    const voice = new Uint8Array(await (await listen(teller, id)).arrayBuffer());
    expect(mp3Seconds(voice)).toBeCloseTo(30, 0);
  });

  it.each([
    ['was typed, and read by Bolbo', { audio: { secs: 12, voice: 'bolbo' as const } }],
    ['is from before its teller knew of other languages', { consent: TRANSLATED_SINCE - 1 }],
    ['is not finished', { finished: false, audience: 'me' as const }],
    [
      'is too short to sound like anyone',
      { said: { words: spread('तो दो भाई थे।', 0, 5), lines: [{ from: 0, to: 3, scene: 'book' }] } },
    ],
  ])('cannot be allowed for a telling that %s', async (_, options) => {
    const id = await posted(options);
    expect(await allow(teller, id)).toBe(400);
  });

  it('is not made in the language of the telling, or in one we do not have', async () => {
    const id = await allowed();
    for (const lang of ['hi', 'fr']) expect(await why(await make(teller, id, lang))).toEqual([404, 'gone']);
  });

  it.each(['refused', 'broken'] as const)(
    'is made the next time when Sarvam’s answer was %s',
    async (how) => {
      const id = await allowed();
      trouble.set('clone', how);
      expect((await make(teller, id)).status).toBe(502);
      expect(await made(id)).toEqual([]);
      trouble.clear();
      expect((await make(teller, id)).status).toBe(204);
    },
  );

  it.each([
    ['the voice', ['clone']],
    ['the captions it says', ['sarvam-105b', 'sarvam-105b-conversations']],
  ] as const)('gets three new tries the next day when %s failed', async (_, services) => {
    const id = await allowed();
    for (const service of services) trouble.set(service, 'refused');
    for (let i = 0; i < 3; i++) expect((await make(teller, id)).status).toBe(502);
    trouble.clear();
    expect((await make(teller, id)).status).toBe(502);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 24 * 3600_000 });
    expect((await make(teller, id)).status).toBe(204);
    vi.useRealTimers();
  });

  it('stops when its own pot is empty, and leaves the others alone', async () => {
    const id = await allowed();
    await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:voices'`).run();
    expect(await why(await make(teller, id))).toEqual([429, 'full']);
    expect((await teller.send('POST', `/api/tellings/${id}/subtitles/en`)).status).toBe(200);
  });
});

describe('what is said in one breath', () => {
  const at = (...starts: number[]) => ({ words: starts.map((s) => ({ w: `${s}।`, s, e: s + 1 })) });
  it.each([
    [
      'sentences until eight seconds are full',
      at(1, 4, 8, 10, 14),
      20,
      [
        [1, 10],
        [10, 20],
      ],
    ],
    [
      'no short one at the end',
      at(0, 9, 15),
      18,
      [
        [0, 9],
        [9, 18],
      ],
    ],
    [
      'a pause counts, because it leaves time',
      at(0, 12),
      24,
      [
        [0, 12],
        [12, 24],
      ],
    ],
    ['everything, when there is little', at(0, 3, 5), 7, [[0, 7]]],
  ])('is %s', (_, words, secs, expected) => {
    expect(breathsOf(words, secs).map(({ at, until }) => [at, until])).toEqual(expected);
  });
});

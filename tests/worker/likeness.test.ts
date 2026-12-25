import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

/** Two breaths: the first two sentences belong together. */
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

  it.each([
    ['taken back', (id: string) => allow(teller, id, 0)],
    ['deleted', (id: string) => teller.status('DELETE', `/api/tellings/${id}`)],
  ])('leaves nothing behind when it is %s while it is being made', async (_, stop) => {
    const id = await allowed();
    const row = await owned(env.DB, teller.id, id);
    if (!row) throw new Error('No telling');
    // The answer of Sarvam comes after they have changed their mind.
    const bindings: Bindings = {
      ...env,
      MEDIA: new Proxy(env.MEDIA, {
        get(media, name) {
          if (name !== 'put') return Reflect.get(media, name).bind(media);
          return async (key: string, ...rest: [ArrayBuffer]) => {
            if (key.includes('voice-')) await stop(id);
            return media.put(key, ...rest);
          };
        },
      }),
    };
    await makeVoice(bindings, row, 'en').catch(() => undefined);
    expect(await made(id)).toEqual([]);
  });

  it.each([
    ['was typed, and read by Bolbo', { audio: { secs: 12, voice: 'bolbo' as const } }],
    ['is from before its teller knew of other languages', { consent: TRANSLATED_SINCE - 1 }],
    ['is not finished', { finished: false, audience: 'me' as const }],
  ])('cannot be allowed for a telling that %s', async (_, options) => {
    const id = await posted(options);
    expect(await allow(teller, id)).toBe(400);
  });

  it('is not made in the language of the telling, or in one we do not have', async () => {
    const id = await allowed();
    for (const lang of ['hi', 'fr']) expect(await why(await make(teller, id, lang))).toEqual([404, 'gone']);
  });

  it('needs five seconds of their voice', async () => {
    const short = { words: spread('तो दो भाई थे।', 0, 3), lines: [{ from: 0, to: 3, scene: 'book' }] };
    const id = await posted({ said: short, audio: { secs: 3 }, mp3: silence(3) });
    await allow(teller, id);
    expect(await why(await make(teller, id))).toEqual([502, 'failed']);
    expect(await made(id)).toEqual([]);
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

  it('stops when its own pot is empty, and leaves the others alone', async () => {
    const id = await allowed();
    await env.DB.prepare(`UPDATE pots SET day_used=day_cap WHERE id='sarvam:voices'`).run();
    expect(await why(await make(teller, id))).toEqual([429, 'full']);
    expect((await teller.send('POST', `/api/tellings/${id}/subtitles/en`)).status).toBe(200);
  });
});

describe('what is said in one breath', () => {
  it('is whole sentences until six seconds are full, each with the time until the next', () => {
    expect(breathsOf(said, 12)).toEqual([
      { text: 'तो दो भाई थे। बड़ा वाला हमेशा किताब लेकर बैठा रहता था।', at: 0.5, until: 7.5 },
      { text: 'छोटा मौका मिलते ही भाग जाता।', at: 7.5, until: 12 },
    ]);
  });
});

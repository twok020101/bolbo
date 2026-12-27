import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Refusal, TellingView } from '../../shared/api.ts';
import { TRANSLATED_SINCE } from '../../shared/consent.ts';
import type { Subtitles } from '../../shared/telling.ts';
import { owned } from '../../worker/db/tellings.ts';
import type { Bindings } from '../../worker/env.ts';
import { spread } from '../../worker/make/sentences.ts';
import { makeSubtitles } from '../../worker/make/subtitles.ts';
import { joining, merging, trouble } from '../../worker/paid/fake.ts';
import { PRICE } from '../../worker/paid/index.ts';
import { Browser, filesOf, person, told } from './helpers.ts';

/** What a telling says, in another language. */

/** Two lines of two sentences and one, and an answer. */
const said = {
  words: [
    ...spread('तो दो भाई थे। बड़ा वाला हमेशा किताब लेकर बैठा रहता था।', 0, 4),
    ...spread('छोटा मौका मिलते ही भाग जाता।', 4.5, 6),
    ...spread('मेरी पतंग।', 7, 8),
  ],
  lines: [
    { from: 0, to: 11, scene: 'book' },
    { from: 12, to: 17, scene: 'field' },
    { from: 18, to: 19, scene: 'answer' },
  ],
};

const paidFrom = (pot: string) =>
  env.DB.prepare('SELECT total_used FROM pots WHERE id=?1').bind(`sarvam:${pot}`).first<number>('total_used');
const get = (browser: Browser, id: string, lang = 'en') =>
  browser.send('GET', `/api/tellings/${id}/subtitles/${lang}`);
const make = (browser: Browser, id: string, lang = 'en') =>
  browser.send('POST', `/api/tellings/${id}/subtitles/${lang}`);
const made = async (browser: Browser, id: string, lang?: string) =>
  (await make(browser, id, lang)).json<Subtitles>();
const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];

let teller: Browser;
beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
  teller = await person('मीरा');
});
afterEach(() => {
  trouble.clear();
  merging.clear();
  joining.clear();
});

const posted = (options: Parameters<typeof told>[1] = {}) =>
  told(teller, { audience: 'everyone', said, ...options });

describe('a telling in another language', () => {
  it('has the same lines, each sentence at the time when it was said', async () => {
    const subtitles = await made(await person(), await posted());
    expect(subtitles.lang).toBe('en');
    expect(subtitles.lines).toEqual(said.lines);
    for (const { w } of subtitles.words) expect(w).toMatch(/^[a-z]+[.।]?$/);
    for (const [i, { from, to }] of said.lines.entries()) {
      const line = subtitles.lines[i];
      const [first, last] = [subtitles.words[line?.from ?? -1], subtitles.words[line?.to ?? -1]];
      expect(first?.s).toBeCloseTo(said.words[from]?.s ?? -1, 2);
      expect(last?.e).toBeCloseTo(said.words[to]?.e ?? -1, 2);
    }
  });

  it('is made and paid for once, and then anyone can read it', async () => {
    const id = await posted();
    expect(await why(await get(new Browser(), id))).toEqual([404, 'gone']);
    const [one, two] = await Promise.all([made(await person(), id), made(await person(), id)]);
    expect(two).toEqual(one);
    expect(await (await get(new Browser(), id)).json()).toEqual(one);
    expect(await made(await person(), id)).toEqual(one);
    expect(await paidFrom('translation')).toBe(PRICE.translate.most);
    // It serves everyone, so its teller doesn't pay.
    expect(await paidFrom('public')).toBe(0);
  });

  it('gives nobody a cookie, and is not made for someone who may not see the telling', async () => {
    const viewer = new Browser();
    expect((await made(viewer, await posted())).lang).toBe('en');
    expect(viewer.cookie).toBe('');
    const id = await told(teller, { audience: 'family', said });
    expect(await why(await make(viewer, id))).toEqual([404, 'gone']);
    expect(await paidFrom('translation')).toBe(PRICE.translate.most);
  });

  it('keeps a sentence as it was said when only that one was mixed up', async () => {
    merging.add('मौका');
    const subtitles = await made(await person(), await posted());
    const shown = subtitles.lines.map(({ from, to }) => subtitles.words.slice(from, to + 1));
    expect(shown[1]?.map(({ w }) => w).join(' ')).toBe('छोटा मौका मिलते ही भाग जाता।');
    expect(shown[0]?.[0]?.w).toMatch(/^[a-z]+$/);
  });

  it('asks again in halves when lines were joined, so that no caption comes too early', async () => {
    const id = await posted();
    const right = await made(await person(), id);
    const other = await posted();
    joining.add('मौका');
    expect((await made(await person(), other)).words).toEqual(right.words);
    expect(await paidFrom('translation')).toBe(2 * PRICE.translate.most);
  });

  it('is refused when most of it was mixed up, and made the next time', async () => {
    const id = await posted();
    merging.add('मौका').add('किताब');
    expect(await why(await make(await person(), id))).toEqual([502, 'failed']);
    merging.clear();
    expect((await made(await person(), id)).lang).toBe('en');
  });

  it('comes from the smaller model when the first one fails', async () => {
    trouble.set('sarvam-105b', 'broken');
    expect((await made(await person(), await posted())).lang).toBe('en');
  });

  it.each([
    ['in the language it was told in', {}, 'hi'],
    ['in a language we do not have', {}, 'fr'],
    ['without words', { said: { ...said, words: said.words.map((word) => ({ ...word, w: '' })) } }, 'en'],
    ['from before its teller knew of this', { consent: TRANSLATED_SINCE - 1 }, 'en'],
  ])('does not exist %s', async (_, options, lang) => {
    const id = await posted(options);
    // Whoever watches it isn't offered one either. In its own language there is nothing to offer.
    const { readable } = await teller.read<TellingView>(`/api/tellings/${id}`);
    expect(readable).toBe(Object.keys(options).length === 0);
    expect(await why(await make(await person(), id, lang))).toEqual([404, 'gone']);
    expect(await paidFrom('translation')).toBe(0);
  });
});

describe('a post', () => {
  const share = (id: string, audience: string) =>
    teller.status('PATCH', `/api/tellings/${id}`, { json: { audience } });

  it('gets its words in Hindi or English before anyone watches it', async () => {
    const id = await told(teller, { said });
    expect(await share(id, 'everyone')).toBe(200);
    await vi.waitUntil(async () => (await get(new Browser(), id)).status === 200);
    const files = await filesOf(id);
    expect(files.filter((name) => name.includes('subtitles'))).toEqual([`t/${id}/subtitles-en.json`]);
  });

  it.each([
    ['only its family may see', 'family', false],
    ['waits for the owner', 'everyone', true],
  ])('is not translated while it %s', async (_, audience, isDoubtful) => {
    if (isDoubtful) trouble.set('prism', 'empty');
    const id = await told(teller, { said });
    expect(await share(id, audience)).toBe(200);
    expect(await paidFrom('translation')).toBe(0);
  });

  it('leaves nothing behind when it is deleted while it is translated', async () => {
    const id = await posted();
    const row = await owned(env.DB, teller.id, id);
    if (!row) throw new Error('not told');
    const deletedFirst = new Proxy(env.MEDIA, {
      get: (media, name: keyof R2Bucket) =>
        name === 'put'
          ? async (...args: Parameters<R2Bucket['put']>) => {
              await teller.status('DELETE', `/api/tellings/${id}`);
              return media.put(...args);
            }
          : media[name].bind(media),
    });
    await makeSubtitles({ ...(env as unknown as Bindings), MEDIA: deletedFirst }, row, 'en');
    expect(await filesOf(id)).toEqual([]);
  });

  it('takes its translations with it when it is deleted', async () => {
    const id = await posted();
    await made(await person(), id);
    await teller.status('DELETE', `/api/tellings/${id}`);
    expect(await filesOf(id)).toEqual([]);
  });
});

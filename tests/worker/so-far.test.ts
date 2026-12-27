import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SoFarSaid } from '../../shared/api.ts';
import type { Spot } from '../../shared/book.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { sendChapter, start } from './an-upload.ts';
import { type Browser, person } from './helpers.ts';

/** What happened in a book until the page where someone stopped. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

type Where = { book?: string; n?: number; at?: Spot; lang?: string };
const ask = (reader: Browser, { book = 'alice', n = 102, at, lang = 'en' }: Where = {}) =>
  reader.send('POST', `/api/books/${book}/sections/${n}/so-far`, { json: { at: at ?? [60, 0], lang } });
const told = async (reader: Browser, where?: Where) => (await ask(reader, where)).json<SoFarSaid>();
const spent = () =>
  env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:talks'`).first<number>('n');

describe('the story so far', () => {
  it('is told aloud, and made only once for everyone who stopped there', async () => {
    const first = await told(await person());
    expect(first.says).toBe(
      'Someone went out. They found a lamp. It fell into the river. Now the lamp is out.',
    );
    expect(first.sound).toBeTruthy();
    const before = await spent();
    expect(before).toBeGreaterThan(0);
    expect(await told(await person())).toEqual(first);
    expect(await spent()).toBe(before);
  });

  it('is made anew for someone who has read further', async () => {
    const reader = await person();
    await told(reader);
    const before = await spent();
    await told(reader, { n: 201, at: [12, 0] });
    expect(await spent()).toBeGreaterThan(before ?? 0);
  });

  it('speaks the language of the page, also in a story that we retold', async () => {
    const { says, lang } = await told(await person(), { lang: 'ta' });
    expect(lang).toBe('ta');
    expect(says).toMatch(/^[\p{Script=Tamil}\p{P}\s]+$/u);
    expect((await ask(await person(), { book: 'bade-bhai-sahab', n: 3, lang: 'hi' })).status).toBe(200);
  });

  it('is still there to read when the voice fails, and gets its voice the next time', async () => {
    trouble.set('bulbul', 'broken');
    const where = { n: 202 };
    const silent = await told(await person(), where);
    expect(silent.says).toBeTruthy();
    expect(silent.sound).toBeUndefined();
    trouble.clear();
    expect((await told(await person(), where)).sound).toBeTruthy();
  });

  it.each([
    ['the first page', { n: 101, at: [0, 0] as Spot }],
    ['a book that nobody has', { book: 'nothing' }],
    ['a section that is not there', { n: 999 }],
  ])('is not there for %s', async (_, where) => {
    expect((await ask(await person(), where)).status).toBe(404);
  });

  it('is told of a book that someone brought, to them alone, and never of a holy text', async () => {
    const owner = await person();
    const bring = async (title: string) => {
      const { id } = await (await start(owner, { title })).json<{ id: string }>();
      const line = 'Then old Mira came with a needle, and they asked Mira for a thread for the coat. ';
      const blocks = [line.repeat(3).trim(), 'The road went on.'].map((t) => ({ k: 'p', t }));
      await sendChapter(owner, id, 1);
      expect(await sendChapter(owner, id, 2, { blocks })).toBe(204);
      return { book: id, n: 201, at: [1, 0] as Spot };
    };
    const own = await bring('The Fox’s Coat');
    expect((await told(owner, own)).says).toMatch(/lamp/);
    expect((await ask(await person(), own)).status).toBe(404);
    expect((await ask(owner, await bring('Psalms'))).status).toBe(404);
  });

  it('needs a language that we have', async () => {
    expect((await ask(await person(), { lang: 'xx' })).status).toBe(400);
  });
});

import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookSaid, HeardTalk } from '../../shared/api.ts';
import type { Spot } from '../../shared/book.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { sendChapter, start } from './an-upload.ts';
import { type Browser, mp3, person } from './helpers.ts';

/** A reader asks the book something. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

type Where = { book?: string; n?: number; at?: Spot; lang?: string; page?: string };
const ask = (reader: Browser, asked: string, { book = 'alice', n = 102, ...where }: Where = {}) =>
  reader.send('POST', `/api/books/${book}/sections/${n}/ask`, {
    json: { at: [60, 0], lang: 'en', asked, ...where },
  });
const answer = async (reader: Browser, asked: string, where?: Where) =>
  (await ask(reader, asked, where)).json<BookSaid>();
const spent = () =>
  env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:talks'`).first<number>('n');
const vectors = async () => (await env.MEDIA.list()).objects.filter(({ key }) => key.includes('vectors-'));

describe('the book', () => {
  it('answers aloud, and shows the line that says so', async () => {
    const said = await answer(await person(), 'Who has the watch?');
    expect(said).toMatchObject({
      says: 'It is about the watch.',
      lang: 'en',
      where: { chapter: 1, lang: 'en' },
    });
    expect(said.where?.line).toMatch(/watch/i);
    expect(said.sound).toBeTruthy();
  });

  it('says nothing about what only later pages tell', async () => {
    const early = await answer(await person(), 'Who has the watch?', { n: 101, at: [1, 0] });
    expect(early).toEqual({ lang: 'en' });
    expect(await answer(await person(), 'Where are the flamingoes?')).toEqual({ lang: 'en' });
  });

  it('weighs a chapter only once for everyone', async () => {
    await answer(await person(), 'Who has the watch?', { n: 301, at: [5, 0] });
    const [before, kept] = [await spent(), (await vectors()).length];
    expect(kept).toBeGreaterThanOrEqual(3);
    await answer(await person(), 'Who has the watch?', { n: 301, at: [5, 0] });
    expect((await vectors()).length).toBe(kept);
    expect(await spent()).toBeGreaterThan(before ?? 0);
  });

  it('still answers when nothing can be weighed, and without a voice', async () => {
    trouble.set('vectors', 'broken');
    trouble.set('bulbul', 'broken');
    const said = await answer(await person(), 'Who has the watch?', { n: 401, at: [3, 0] });
    expect(said.says).toBeTruthy();
    expect(said.sound).toBeUndefined();
  });

  it('rests while there are no credits, takes nothing for it, and answers at once when there are new ones', async () => {
    const reader = await person();
    for (const service of ['vectors', 'prism', 'sarvam-105b', 'sarvam-105b-conversations'] as const)
      trouble.set(service, 'unpaid');
    for (let i = 0; i < 4; i++) {
      const reply = await ask(reader, 'Who has the watch?', { n: 202, at: [3, 0] });
      expect([reply.status, await reply.json()]).toEqual([503, { error: 'resting' }]);
    }
    expect(await spent()).toBe(0);
    trouble.clear();
    expect((await answer(reader, 'Who has the watch?', { n: 202, at: [3, 0] })).says).toBeTruthy();
  });

  it('lets the other model answer when the first one made something up', async () => {
    const said = await answer(await person(), 'Did they invent the waistcoat?');
    expect(said.says).toBe('It is about the waistcoat.');
  });

  it('names nobody that the pages only suspect', async () => {
    expect(await answer(await person(), 'Who took the waistcoat?')).toEqual({ lang: 'en' });
  });

  it('answers in the language of the question, also in a story that we retold', async () => {
    const said = await answer(await person(), 'कौन?', {
      book: 'bade-bhai-sahab',
      n: 3,
      lang: 'hi',
      page: 'hi',
    });
    expect(said.lang).toBe('hi');
  });

  it('tells someone in danger who listens', async () => {
    const said = await answer(await person(), 'I want to die.');
    expect(said.isCare).toBe(true);
    expect(said.where).toBeUndefined();
  });

  it.each([
    ['a book that nobody has', { book: 'nothing' }],
    ['a section that is not there', { n: 999 }],
  ])('is not there for %s', async (_, where) => {
    expect((await ask(await person(), 'Who?', where)).status).toBe(404);
  });

  it('answers for the one who brought it alone, and never from a holy text', async () => {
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
    expect((await answer(owner, 'Who had a needle?', own)).where?.line).toMatch(/needle/);
    expect((await ask(await person(), 'Who had a needle?', own)).status).toBe(404);
    expect((await ask(owner, 'Who had a needle?', await bring('Psalms'))).status).toBe(404);
  });

  it.each([
    ['a language that we do not have', 'Who?', { lang: 'xx' }],
    ['nothing asked', ' ', {}],
    ['far too much asked', 'who '.repeat(500), {}],
  ])('refuses %s', async (_, asked, where) => {
    expect((await ask(await person(), asked, where)).status).toBe(400);
  });
});

describe('a question asked aloud', () => {
  const hear = (reader: Browser, body = mp3(3), book = 'alice') =>
    reader.send('PUT', `/api/books/${book}/sections/102/hear`, { body });
  const heard = async () => (await hear(await person())).json<HeardTalk>();

  it('is written down the way they meant it', async () => {
    expect(await heard()).toEqual({ text: 'Who has the watch?', lang: 'en' });
  });

  it('is heard by Saaras when Dictate fails', async () => {
    trouble.set('dictate', 'broken');
    const { text, lang } = await heard();
    expect(text).toBeTruthy();
    expect(lang).toBe('hi');
  });

  it('is refused when it is too long, no recording, or about no book', async () => {
    const reader = await person();
    expect((await hear(reader, mp3(40))).status).toBe(400);
    expect((await hear(reader, new Uint8Array(500))).status).toBe(400);
    expect((await hear(reader, mp3(3), 'nothing')).status).toBe(404);
  });
});

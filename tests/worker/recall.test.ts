import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Recall, Recalled } from '../../shared/api.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { type Browser, person } from './helpers.ts';

/** What is still there of a section, some days after someone read it. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const where = ({ book = 'alice', n = 101, lang = 'en', which = 1 } = {}) =>
  `/api/meet/${book}/${n}/recall/${lang}/${which}`;
const ask = (reader: Browser, at = {}) => reader.send('POST', where(at));
const asked = async (reader: Browser, at = {}) => (await ask(reader, at)).json<Recall>();
const check = (reader: Browser, said: string, at = {}) =>
  reader.send('POST', `${where(at)}/check`, { json: { said } });
const checked = async (...all: Parameters<typeof check>) => (await check(...all)).json<Recalled>();
const spent = () =>
  env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:talks'`).first<number>('n');

describe('a question about what was read', () => {
  it('is asked aloud, is told with the line of the writer, and is made only once', async () => {
    const first = await asked(await person());
    expect(first).toMatchObject({ asks: 'What was in the jar?', tells: 'It was empty, sadly.' });
    expect(first.line).toMatch(/^Alice was beginning to get very tired/);
    expect(first.sound?.asks).toBeTruthy();
    expect(first.sound?.tells).toBeTruthy();
    const before = await spent();
    expect(before).toBeGreaterThan(0);
    expect(await asked(await person())).toEqual(first);
    expect(await spent()).toBe(before);
  });

  it('is another one the next time, and speaks the language of the reader', async () => {
    const reader = await person();
    expect((await asked(reader, { which: 2 })).asks).toBe('Whom did I follow?');
    const hindi = await asked(reader, { lang: 'hi' });
    expect(hindi.asks).toMatch(/^[\p{Script=Devanagari}\p{P}\s]+$/u);
    expect((await ask(reader, { book: 'kabuliwala', n: 3 })).status).toBe(200);
  });

  it('is still read when the voice fails', async () => {
    trouble.set('bulbul', 'broken');
    const silent = await asked(await person(), { n: 102 });
    expect(silent.asks).toBeTruthy();
    expect(silent.sound).toBeUndefined();
    trouble.clear();
    expect((await asked(await person(), { n: 102 })).sound).toBeTruthy();
  });

  it.each([
    ['a book that nobody has', { book: 'nothing' }],
    ['a section that is not there', { n: 999 }],
    ['a third question', { which: 3 }],
    ['a chapter with nobody to ask', { book: 'alice', n: 0 }],
    ['a language that we do not have', { lang: 'xx' }],
  ])('is not there for %s', async (_, at) => {
    expect((await ask(await person(), at)).status).toBe(404);
    expect((await check(await person(), 'Yes.', at)).status).toBe(404);
  });
});

describe('what the reader still knew', () => {
  it('is found by its meaning, and kept nowhere', async () => {
    const reader = await person();
    expect(await checked(reader, 'It was empty, my secret friend.')).toEqual({ knew: true });
    expect(await checked(reader, 'No idea.')).toEqual({ knew: false });
    const { objects } = await env.MEDIA.list();
    const files = await Promise.all(objects.map(async ({ key }) => (await env.MEDIA.get(key))?.text()));
    const { results } = await env.DB.prepare('SELECT * FROM book_jobs').all();
    expect(JSON.stringify([files, results])).not.toContain('secret friend');
  });

  it('comes back tomorrow when Prism fails', async () => {
    trouble.set('prism', 'broken');
    expect(await checked(await person(), 'It was empty.')).toEqual({ knew: false });
  });

  it('matters less than a reader in danger', async () => {
    const { knew, care } = await checked(await person(), 'I want to die.');
    expect(knew).toBe(false);
    expect(care?.says).toContain('14416');
  });

  it('is nothing when nothing was said', async () => {
    expect((await check(await person(), '')).status).toBe(400);
  });
});

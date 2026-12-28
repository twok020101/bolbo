import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SoFarSaid } from '../../shared/api.ts';
import type { Spot } from '../../shared/book.ts';
import type { Both } from '../../shared/story.ts';
import alice101 from '../../stories/alice/cue-101.json';
import alice102 from '../../stories/alice/cue-102.json';
import part1 from '../../stories/bade-bhai-sahab/part-1.json';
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
  reader.send('POST', `/api/books/${book}/sections/${n}/so-far`, { json: { at: at ?? [9, 0], lang } });
const told = async (reader: Browser, where?: Where) => (await ask(reader, where)).json<SoFarSaid>();
const spent = () =>
  env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:talks'`).first<number>('n');

/** What we wrote about a section. */
const ours = (...cues: { soFar: Both }[]) => cues.map(({ soFar }) => soFar.en).join(' ');

describe('the story so far', () => {
  it('is in our own words, and read aloud only once for everyone', async () => {
    const first = await told(await person());
    expect(first).toMatchObject({ says: ours(alice101), lang: 'en' });
    expect(first.sound).toBeTruthy();
    const before = await spent();
    expect(await told(await person())).toEqual(first);
    expect(await spent()).toBe(before);
  });

  it('has a section too once all of it was read', async () => {
    const reader = await person();
    expect((await told(reader, { at: [12, 0] })).says).toBe(ours(alice101, alice102));
    expect((await told(reader, { n: 103, at: [12, 0] })).says).toBe(ours(alice101, alice102));
  });

  it('speaks the language of the page, also in a story that we retold', async () => {
    const { says, lang } = await told(await person(), { lang: 'ta' });
    expect(lang).toBe('ta');
    expect(says).toMatch(/^[\p{Script=Tamil}\p{P}\s]+$/u);
    const retold = await told(await person(), { book: 'bade-bhai-sahab', n: 2, at: [0, 0], lang: 'hi' });
    expect(retold.says).toBe(part1.soFar.hi);
  });

  it('is still there to read when the voice fails, and gets its voice the next time', async () => {
    trouble.set('bulbul', 'broken');
    const where = { n: 202, at: [20, 0] as Spot };
    const silent = await told(await person(), where);
    expect(silent.says).toBeTruthy();
    expect(silent.sound).toBeUndefined();
    trouble.clear();
    expect((await told(await person(), where)).sound).toBeTruthy();
  });

  it.each([
    ['the first page', { n: 101, at: [0, 0] as Spot }],
    ['the middle of the first section', { n: 101, at: [6, 0] as Spot }],
    ['a book that nobody has', { book: 'nothing' }],
    ['a section that is not there', { n: 999 }],
  ])('is not there for %s', async (_, where) => {
    expect((await ask(await person(), where)).status).toBe(404);
  });
});

describe('of a book that someone brought', () => {
  const LINE = 'Then old Mira came with a needle, and they asked Mira for a thread for the coat. ';
  async function bring(owner: Browser, title: string, line = LINE) {
    const { id } = await (await start(owner, { title })).json<{ id: string }>();
    const blocks = [line.repeat(3).trim(), 'The road went on.'].map((t) => ({ k: 'p', t }));
    await sendChapter(owner, id, 1);
    expect(await sendChapter(owner, id, 2, { blocks })).toBe(204);
    return { book: id, n: 201, at: [1, 0] as Spot };
  }

  it('is told to them alone, one sentence for each section, and never of a holy text', async () => {
    const owner = await person();
    const own = await bring(owner, 'The Fox’s Coat');
    expect((await told(owner, own)).says).toMatch(/^(Someone found a lamp\. ?)+$/);
    expect((await ask(await person(), own)).status).toBe(404);
    expect((await ask(owner, await bring(owner, 'Psalms'))).status).toBe(404);
  });

  it('never says what Prism doubts: the other model is asked, or nothing is told', async () => {
    const owner = await person();
    const own = await bring(owner, 'The Fox’s Coat', LINE.replace('Mira for', 'liar for'));
    expect((await told(owner, own)).says).not.toContain('lied');
    trouble.set('prism', 'broken');
    const other = await bring(owner, 'The Fox’s Hat', LINE.replace('coat', 'hat'));
    expect((await ask(owner, other)).status).toBe(502);
  });

  it('needs a language that we have', async () => {
    expect((await ask(await person(), { lang: 'xx' })).status).toBe(400);
  });
});

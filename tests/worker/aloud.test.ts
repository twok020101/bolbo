import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskAloud, Refusal } from '../../shared/api.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { fakeFetch, trouble } from '../../worker/paid/fake.ts';
import { Browser, person } from './helpers.ts';
import { BOOK } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);
vi.mock(import('../../worker/paid/fake.ts'), async (load) => {
  const real = await load();
  return { ...real, fakeFetch: vi.fn(real.fakeFetch) };
});

beforeEach(async () => {
  vi.mocked(fakeFetch).mockClear();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM book_jobs'),
    env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1'),
  ]);
  const { objects } = await env.MEDIA.list({ prefix: 'b/' });
  await env.MEDIA.delete(objects.map(({ key }) => key));
});
afterEach(() => trouble.clear());

const FOX: AskAloud = { block: 1, sentence: 0, lang: 'en' };
const listen = (reader: Browser, asked: object = {}, n = 101, book = BOOK.id) =>
  reader.send('POST', `/api/books/${book}/sections/${n}/aloud`, { json: { ...FOX, ...asked } });
const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];
const paidFrom = (pot: string) =>
  env.DB.prepare('SELECT total_used AS n FROM pots WHERE id=?1').bind(`sarvam:${pot}`).first<number>('n');
const sounds = async () =>
  (await env.MEDIA.list({ prefix: `b/${BOOK.id}/aloud-` })).objects.map(({ key }) => key);

describe('a book read aloud', () => {
  it('comes a few sentences at a time, and is paid for once, for everyone', async () => {
    const [one, two] = await Promise.all([person(), person()]);
    const reply = await listen(one);
    expect(reply.headers.get('content-type')).toBe('audio/mpeg');
    const mp3 = await reply.arrayBuffer();
    expect(mp3Seconds(new Uint8Array(mp3))).toBeGreaterThan(1);
    // 67 letters, at a quarter of a paisa each.
    expect(await paidFrom('reading')).toBe(17);
    expect(await (await listen(two)).arrayBuffer()).toEqual(mp3);
    expect(await paidFrom('reading')).toBe(17);
    expect(await sounds()).toHaveLength(1);
  });

  it('is only known by the place where such a piece begins', async () => {
    const reader = await person();
    // The second sentence is said together with the first.
    for (const wrong of [{ sentence: 1 }, { block: 2 }, { block: 99 }])
      expect(await why(await listen(reader, wrong))).toEqual([404, 'gone']);
    for (const wrong of [{ sentence: -1 }, { lang: 'fr' }, { block: 'one' }])
      expect(await why(await listen(reader, wrong))).toEqual([400, 'bad']);
    expect(await paidFrom('reading')).toBe(0);
  });

  it('reads a page in another language as it is translated', async () => {
    const reader = await person();
    await listen(reader);
    expect((await listen(reader, { lang: 'ta' })).status).toBe(200);
    expect(await paidFrom('translation')).toBeGreaterThan(0);
    expect(await sounds()).toHaveLength(2);
    // Sections begin in the middle of a paragraph.
    expect((await listen(reader, { block: 6, sentence: 1, lang: 'hi' }, 102)).status).toBe(200);
  });

  it('reads what we retold, in the two languages it has', async () => {
    const reader = await person();
    const [hindi, english, tamil] = await Promise.all(
      (['hi', 'en', 'ta'] as const).map((lang) => listen(reader, { block: 0, lang }, 1, 'bade-bhai-sahab')),
    );
    expect([hindi?.status, english?.status, tamil?.status]).toEqual([200, 200, 404]);
  });

  it('has a voice for everyone in a story, who may begin in the middle of a sentence', async () => {
    const reader = await person();
    // “and what is the use of a book,” thought Alice “without pictures or conversations?”
    const alice = { block: 0, letter: 219 };
    const says = async (what: object) => (await listen(reader, { ...what, lang: 'en' }, 101, 'alice')).status;
    expect(await says({ block: 0 })).toBe(200);
    expect(await says(alice)).toBe(200);
    expect(await says({ block: 0, letter: 220 })).toBe(404);
    const [one, two] = vi.mocked(fakeFetch).mock.calls.map(([, { body }]) => JSON.parse(String(body)));
    expect(one).toMatchObject({
      speaker: 'shubh_en_audiobook',
      text: expect.stringMatching(/conversations in it,$/),
    });
    expect(two).toMatchObject({ speaker: 'nupur_en_kids', text: '“and what is the use of a book,”' });
  });

  it('says one word for someone who is stuck on it, by the narrator', async () => {
    const reader = await person();
    const word = (what: object) => listen(reader, { block: 0, isWord: true, ...what }, 101, 'alice');
    // “ stands before “and”, and Alice has a voice of her own.
    for (const letter of [0, 219]) expect((await word({ letter })).status).toBe(200);
    const said = vi.mocked(fakeFetch).mock.calls.map(([, { body }]) => JSON.parse(String(body)));
    expect(said).toMatchObject([
      { text: 'Alice', speaker: 'shubh_en_audiobook' },
      { text: 'and', speaker: 'shubh_en_audiobook' },
    ]);
    // In the middle of a word, and after the end.
    for (const letter of [2, 5000]) expect(await why(await word({ letter }))).toEqual([404, 'gone']);
    expect(await why(await word({ isWord: false }))).toEqual([400, 'bad']);
  });

  it('is refused for a stranger, when Bulbul fails and when the money is used up', async () => {
    expect(await why(await listen(new Browser()))).toEqual([404, 'gone']);
    const reader = await person();
    trouble.set('bulbul', 'refused');
    expect(await why(await listen(reader))).toEqual([502, 'failed']);
    trouble.clear();
    expect((await listen(reader)).status).toBe(200);
    await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:reading'`).run();
    expect((await listen(reader)).status).toBe(200);
    expect(await why(await listen(reader, { block: 0 }))).toEqual([429, 'full']);
  });

  it('puts nothing of the book into the database', async () => {
    await listen(await person());
    const { results } = await env.DB.prepare('SELECT step FROM book_jobs').all<{ step: string }>();
    expect(results.map(({ step }) => step)).toEqual([expect.stringMatching(/^aloud-[0-9a-f]{64}$/)]);
  });
});

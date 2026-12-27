import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskAloud, Refusal } from '../../shared/api.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { Browser, person } from './helpers.ts';
import { BOOK } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);

beforeEach(async () => {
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

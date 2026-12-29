import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Met, Recall, Reply } from '../../shared/api.ts';
import type { Block } from '../../shared/book.ts';
import { readBookFile } from '../../worker/files.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { sendChapter, start, upload } from './an-upload.ts';
import { type Browser, person } from './helpers.ts';

/** Talking with the people in a book that someone brought. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const p = (t: string): Block => ({ k: 'p', t });
const MIRA = 'Then old Mira came with a needle. They asked Mira for a thread.';

/** The made-up book with this as its second chapter, which is one section. */
async function bring(owner: Browser, text: string, title = 'The Fox’s Coat') {
  const { id } = await (await start(owner, { title })).json<{ id: string }>();
  await sendChapter(owner, id, 1);
  expect(await sendChapter(owner, id, 2, { blocks: [p(text), p('The road went on.')] })).toBe(204);
  return id;
}
const ask = (reader: Browser, book: string, n = 201) => reader.send('POST', `/api/meet/${book}/${n}`);
const who = async (...asked: Parameters<typeof ask>) => (await ask(...asked)).json<Met>();
const spent = () => env.DB.prepare('SELECT SUM(total_used) AS n FROM pots').first<number>('n');

describe('someone in a book of their own', () => {
  it('is found, with a puppet that is there already, and only once', async () => {
    const owner = await person();
    const book = await bring(owner, MIRA);
    const met = await who(owner, book);
    expect(met).toEqual({
      guests: [{ id: 'p1', name: { en: 'Mira', hi: expect.any(String) }, picture: 'boy-stand', h: 43 }],
      never: false,
    });
    const [mira] = (await readBookFile(env.MEDIA, book, 'guests-201')) ?? [];
    expect(mira).toMatchObject({ who: 'a girl who mends coats', manner: 'quick and curious' });
    const before = await spent();
    expect(await who(owner, book)).toEqual(met);
    expect(await spent()).toBe(before);
  });

  it('talks with the reader, and asks later what they remember', async () => {
    const owner = await person();
    const book = await bring(owner, MIRA);
    const talk = [
      { by: 'them', text: 'Hello.' },
      { by: 'me', text: 'What are you sewing?' },
    ];
    for (const said of [[], talk]) {
      const answer = await owner.send('POST', `/api/meet/${book}/201/p1`, {
        json: { lang: 'en', talk: said },
      });
      expect(await answer.json<Reply>()).toMatchObject({ sound: expect.any(String), isOver: false });
    }
    const recall = await owner.send('POST', `/api/meet/${book}/201/recall/en/1`);
    expect(await recall.json<Recall>()).toMatchObject({ asks: 'What was in the jar?', line: MIRA });
  });

  it('is there for nobody else', async () => {
    const owner = await person();
    const book = await bring(owner, MIRA);
    await who(owner, book);
    const other = await person();
    expect((await ask(other, book)).status).toBe(404);
    const talk = await other.send('POST', `/api/meet/${book}/201/p1`, { json: { lang: 'en', talk: [] } });
    expect(talk.status).toBe(404);
  });

  it('is nobody in a holy text, in what is not for everyone, or when they really lived', async () => {
    const metIn = async (...what: [text: string, title?: string]) => {
      const owner = await person();
      return who(owner, await bring(owner, ...what));
    };
    const nobody = { guests: [], never: false };
    expect(await metIn(`${MIRA} Something obscene was on the door.`)).toEqual(nobody);
    expect(await metIn(MIRA.replaceAll('Mira', 'Gandhi'))).toEqual(nobody);
    // A whole book of psalms is never asked about again.
    expect(await metIn(MIRA, 'Psalms')).toEqual({ guests: [], never: true });
    expect(await metIn('The road went on. It rained.')).toEqual(nobody);
  });

  it('is looked for again when Sarvam did not answer', async () => {
    const owner = await person();
    const book = await bring(owner, MIRA);
    trouble.set('sarvam-105b', 'broken');
    trouble.set('sarvam-105b-conversations', 'broken');
    expect((await ask(owner, book)).status).toBe(502);
    trouble.clear();
    expect((await who(owner, book)).guests).toHaveLength(1);

    // Without its check, nobody knows whether it is holy.
    const other = await bring(owner, MIRA);
    trouble.set('prism', 'broken');
    expect((await ask(owner, other)).status).toBe(502);
    trouble.set('prism', 'unpaid');
    expect(await (await ask(owner, other)).json()).toEqual({ error: 'resting' });
  });

  it('is not there without the text, and goes with the book', async () => {
    const owner = await person();
    const book = await upload(owner);
    expect((await ask(owner, book, 999)).status).toBe(404);
    await who(owner, book);
    await owner.send('DELETE', `/api/books/${book}`);
    expect((await ask(owner, book)).status).toBe(404);
    expect((await env.MEDIA.list({ prefix: `b/${book}/` })).objects).toEqual([]);
  });

  it('is the same on the shelf as before', async () => {
    const met = await who(await person(), 'alice');
    expect(met.guests.map(({ id }) => id)).toContain('p1');
    expect(JSON.stringify(met)).not.toContain('voice');
  });
});

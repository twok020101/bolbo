import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReadPhoto } from '../../shared/api.ts';
import { PHOTO_BYTES } from '../../shared/limits.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { type Browser, person } from './helpers.ts';

/** A photo of a page of a paper book comes in, and its words go back. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const jpeg = (bytes = 100) => {
  const photo = new Uint8Array(bytes);
  photo.set([0xff, 0xd8, 0xff]);
  return photo;
};
const send = (reader: Browser, { lang = 'en', body = jpeg() } = {}) =>
  reader.send('POST', `/api/paper/${lang}`, { body });

describe('a photo of a page', () => {
  it('is read for its reader, and paid from the pot for their own books', async () => {
    const reply = await send(await person());
    expect((await reply.json<ReadPhoto>()).lines).toEqual([
      { k: 'h2', t: 'The Lamp' },
      { k: 'p', t: 'Asha took the lamp and left the house. Nobody saw her go, and the road was empty.' },
      { k: 'p', t: 'At the river an old man sat in his boat and' },
    ]);
    const { n } = (await env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:uploads'`).first<{
      n: number;
    }>()) ?? { n: 0 };
    expect(n).toBe(60);
  });

  it('leaves nothing of it with us', async () => {
    const before = (await env.MEDIA.list()).objects.length;
    await send(await person(), { lang: 'hi' });
    expect((await env.MEDIA.list()).objects).toHaveLength(before);
  });

  it('can have no words on it', async () => {
    trouble.set('page', 'empty');
    expect(await (await send(await person())).json()).toEqual({ lines: [] });
  });

  it('is refused when it is no photo, too big, or in a language we don’t have', async () => {
    const reader = await person();
    expect((await send(reader, { body: new Uint8Array(100) })).status).toBe(400);
    expect((await send(reader, { body: jpeg(PHOTO_BYTES + 1) })).status).toBe(400);
    expect((await send(reader, { lang: 'fr' })).status).toBe(400);
  });

  it('can be sent again when Sarvam fails', async () => {
    const reader = await person();
    trouble.set('page', 'broken');
    expect((await send(reader)).status).toBe(502);
    trouble.clear();
    expect((await send(reader)).status).toBe(200);
  });
});

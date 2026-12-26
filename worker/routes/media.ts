import { Hono } from 'hono';
import { visible } from '../db/tellings.ts';
import type { App } from '../env.ts';
import { folder } from '../files.ts';
import { myId, refuse } from '../guard.ts';

/** The names of the others are the same in the address. */
const fileOf = (name: string) => (name.startsWith('voice') ? `${name}.mp3` : name);

/**
 * Which bytes a Range header asks for: undefined for all of them, null when they are past the end.
 * R2 reads the header too, but answers with the whole file when it is past the end.
 */
export function stretch(range: string | undefined, size: number) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? '') ?? [];
  if (!from && !to) return undefined;
  // 'bytes=-500' means the last 500.
  const offset = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (from && to && Number(to) < offset) return undefined;
  return offset > end ? null : { offset, length: end - offset + 1 };
}

export const media = new Hono<App>();

/** Phones ask for the sound a stretch at a time, and iPhones refuse to play it without a 206. */
media.get('/:id/:file{voice|voice-[a-z]+|picture|cast-[a-z]+}', async (c) => {
  const telling = await visible(c.env.DB, myId(c), c.req.param('id'));
  const name = c.req.param('file');
  // Nobody hears a made voice once its teller has taken back the permission, even if deleting it failed.
  const isMade = name.startsWith('voice-');
  if (!telling || (isMade && !telling.likeness)) return refuse(c, 'gone');
  const key = folder(telling.id) + fileOf(name);
  const isHead = c.req.method === 'HEAD';
  // The feed asks for whole voices, and then one trip to R2 is enough. Others need the size or the etag first.
  const isPlain = !isHead && !c.req.header('range') && !c.req.header('if-none-match');
  const whole = isPlain ? await c.env.MEDIA.get(key) : null;
  const file = whole ?? (await c.env.MEDIA.head(key));
  if (!file) return refuse(c, 'gone');

  const headers = new Headers({
    'accept-ranges': 'bytes',
    etag: file.httpEtag,
    // Nobody between us and the phone may keep it. The phone asks again each time, unless it is public.
    // It also asks for a made voice, because its teller may have taken that back.
    'cache-control': telling.public && !isMade ? 'private, max-age=300' : 'private, no-cache',
  });
  if (c.req.header('if-none-match')?.includes(file.httpEtag))
    return new Response(null, { status: 304, headers });

  const part = stretch(c.req.header('range'), file.size);
  if (part === null) {
    headers.set('content-range', `bytes */${file.size}`);
    return new Response(null, { status: 416, headers });
  }
  file.writeHttpMetadata(headers);
  headers.set('content-length', String(part?.length ?? file.size));
  if (part)
    headers.set('content-range', `bytes ${part.offset}-${part.offset + part.length - 1}/${file.size}`);
  const body = isHead ? null : (whole ?? (await c.env.MEDIA.get(key, { range: part })))?.body;
  return new Response(body, { status: part ? 206 : 200, headers });
});

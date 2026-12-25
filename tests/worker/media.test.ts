import { expect, it } from 'vitest';
import { Browser, person, told, VOICE } from './helpers.ts';

const public_ = { audience: 'everyone', thing: { said: 'पतंग', state: 'ready' } } as const;

it.each([
  [undefined, 200, null, 0, 1000],
  ['bytes=0-1', 206, 'bytes 0-1/1000', 0, 2],
  ['bytes=0-', 206, 'bytes 0-999/1000', 0, 1000],
  ['bytes=500-', 206, 'bytes 500-999/1000', 500, 1000],
  ['bytes=990-5000', 206, 'bytes 990-999/1000', 990, 1000],
  ['bytes=-100', 206, 'bytes 900-999/1000', 900, 1000],
  ['bytes=-5000', 206, 'bytes 0-999/1000', 0, 1000],
  ['bytes=1000-', 416, 'bytes */1000', 0, 0],
  ['bytes=0-1,5-6', 200, null, 0, 1000],
  ['nonsense', 200, null, 0, 1000],
])('answers a request for %s with %i', async (range, status, sent, from, to) => {
  const id = await told(await person('मीरा'), public_);
  const headers: Record<string, string> = range ? { range } : {};
  const ask = (method: string) => new Browser().send(method, `/api/media/${id}/voice`, { headers });
  const reply = await ask('GET');
  expect(reply.status).toBe(status);
  expect(reply.headers.get('content-range')).toBe(sent);
  expect(new Uint8Array(await reply.arrayBuffer())).toEqual(VOICE.slice(from, to));

  const head = await ask('HEAD');
  expect(head.status).toBe(status);
  expect(head.headers.get('content-range')).toBe(sent);
  expect((await head.arrayBuffer()).byteLength).toBe(0);
  if (status !== 416) expect(head.headers.get('content-length')).toBe(String(to - from));
});

it('says what the file is, and that it has not changed', async () => {
  const id = await told(await person('मीरा'), public_);
  const viewer = new Browser();
  const voice = await viewer.send('HEAD', `/api/media/${id}/voice`);
  const picture = await viewer.send('HEAD', `/api/media/${id}/picture`);
  expect(voice.headers.get('content-type')).toBe('audio/mpeg');
  expect(voice.headers.get('accept-ranges')).toBe('bytes');
  expect(picture.headers.get('content-type')).toBe('image/webp');
  const headers = { 'if-none-match': voice.headers.get('etag') ?? '', range: 'bytes=0-1' };
  expect(await viewer.status('GET', `/api/media/${id}/voice`, { headers })).toBe(304);
});

it('lets only the phone keep a voice, and only a public one without asking again', async () => {
  const teller = await person('मीरा');
  const caching = async (id: string) =>
    (await teller.send('HEAD', `/api/media/${id}/voice`)).headers.get('cache-control');
  expect(await caching(await told(teller, public_))).toBe('private, max-age=300');
  expect(await caching(await told(teller, { audience: 'family' }))).toBe('private, no-cache');
  expect(await caching(await told(teller, { audience: 'everyone', review: 'held' }))).toBe(
    'private, no-cache',
  );
});

it('has nothing to send for a telling without a voice', async () => {
  const teller = await person('मीरा');
  const id = await told(teller, { finished: false });
  expect(await teller.status('GET', `/api/media/${id}/voice`)).toBe(404);
  expect(await teller.status('GET', `/api/media/${id}/anything`)).toBe(404);
});

import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../web/api.ts';

/** A reply that begins well, and whose connection is lost before the rest has come. */
const cutOff = () =>
  new Response(
    new ReadableStream({
      start(body) {
        body.enqueue(new TextEncoder().encode('{"id":'));
        body.error(new TypeError('network error'));
      },
    }),
  );

afterEach(() => void vi.unstubAllGlobals());

it('calls a connection offline when it is lost in the middle of a reply', async () => {
  vi.stubGlobal('fetch', async () => cutOff());
  await expect(api.me()).rejects.toMatchObject({ why: 'offline' });
  await expect(api.speak('x', 'पतंग')).rejects.toMatchObject({ why: 'offline' });
  await expect(api.voiceFile('/api/media/x/voice', new AbortController().signal)).rejects.toMatchObject({
    why: 'offline',
  });
});

it('does not call it offline when the screen was left', async () => {
  vi.stubGlobal('fetch', async () => cutOff());
  await expect(api.voiceFile('/api/media/x/voice', AbortSignal.abort())).rejects.toBeInstanceOf(TypeError);
});

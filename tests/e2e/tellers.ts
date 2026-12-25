import { type APIRequestContext, expect, request } from '@playwright/test';
import type { Me } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';

/** People with finished tellings, made through the app's own addresses and with fake AI. */

/** A silent MP3, in frames of 36 ms. */
function silence(secs: number): Buffer {
  const frame = Buffer.alloc(36);
  frame.set([0xff, 0xf3, 0x18, 0xc4]);
  return Buffer.concat(new Array(Math.round(secs / 0.036)).fill(frame));
}

type Told = {
  part?: number;
  secs?: number;
  /** Typed, and read by Bolbo's voice. */
  typed?: boolean;
};

type Body = Pick<NonNullable<Parameters<APIRequestContext['fetch']>[1]>, 'data' | 'headers'>;

export type Teller = Awaited<ReturnType<typeof teller>>;

/** Someone new with this name. `address` is where the app runs. `page.request` makes it the person at that page. */
export async function teller(name: string, address = '', browser?: APIRequestContext) {
  const server = browser ?? (await request.newContext());
  const send = async (method: string, path: string, { data, headers }: Body = {}) => {
    const reply = await server.fetch(`${address}/api${path}`, {
      method,
      data,
      headers: { ...headers, origin: address },
    });
    expect(reply.ok(), `${method} ${path}: ${reply.status()}`).toBe(true);
    return reply;
  };
  await send('POST', '/me', { data: {} });
  await send('PATCH', '/me', { data: { name } });

  return {
    name,
    /** Tells a part and shares it with everyone. Returns its id. */
    async tells({ part = 1, secs = 3, typed = false }: Told = {}): Promise<string> {
      const id = crypto.randomUUID();
      const telling = `/tellings/${id}`;
      const mp3 = { data: silence(secs), headers: { 'content-type': 'audio/mpeg' } };
      await send('POST', '/tellings', { data: { id, story: 'bade-bhai-sahab', part, consent: CONSENT } });
      if (typed) await send('POST', `${telling}/speak`, { data: { text: 'तो दो भाई थे' } });
      await send('PUT', `${telling}/pieces/0?at=0`, mp3);
      await send('POST', `${telling}/make`, { data: { pieces: 1, cuts: [], secs, loud: '' } });
      await send('PUT', `${telling}/voice`, mp3);
      await send('PATCH', telling, { data: { audience: 'everyone' } });
      return id;
    },
    async likes(...ids: string[]): Promise<void> {
      for (const id of ids) await send('PUT', `/tellings/${id}/heart`);
    },
    async removes(id: string): Promise<void> {
      await send('DELETE', `/tellings/${id}`);
    },
    me: async (): Promise<Me> => (await send('GET', '/me')).json(),
  };
}

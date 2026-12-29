import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type HeardSoFar, LINE_REFUSED } from '../../shared/api.ts';
import { LIVE_PIECE, LIVE_RATE } from '../../shared/limits.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { fakeEars } from '../../worker/paid/fake-ears.ts';
import { Browser, person } from './helpers.ts';

vi.mock(import('../../worker/paid/fake-ears.ts'), async (load) => {
  const real = await load();
  return { ...real, fakeEars: vi.fn(real.fakeEars) };
});

beforeEach(async () => {
  vi.mocked(fakeEars).mockClear();
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const PATH = '/api/books/alice/sections/101/follow/en';
const UPGRADE = { upgrade: 'websocket' };
const paidFrom = (pot: string) =>
  env.DB.prepare('SELECT total_used AS n FROM pots WHERE id=?1').bind(`sarvam:${pot}`).first<number>('n');
/** A piece of sound, as a phone sends it. */
const sound = (loud: number, secs = LIVE_PIECE) => new Int16Array(secs * LIVE_RATE).fill(loud).buffer;

/** What comes back, and how the line was closed. */
async function line(reader: Browser, path = PATH) {
  const { status, webSocket } = await reader.send('GET', path, { headers: UPGRADE });
  expect(status).toBe(101);
  if (!webSocket) throw new Error('No line');
  const heard: HeardSoFar[] = [];
  const closed = new Promise<[code: number, reason: string]>((resolve) =>
    webSocket.addEventListener('close', ({ code, reason }) => resolve([code, reason])),
  );
  const isThere = new Promise<void>((resolve) =>
    webSocket.addEventListener('message', ({ data }) => {
      const said: HeardSoFar = JSON.parse(String(data));
      if (said.text) heard.push(said);
      else resolve();
    }),
  );
  webSocket.accept();
  await Promise.race([isThere, closed]);
  return { webSocket, heard, closed };
}

describe('someone reads a page aloud', () => {
  it('goes to Saaras while they read, and what it hears comes back', async () => {
    const { webSocket, heard } = await line(await person());
    webSocket.send(sound(5000));
    webSocket.send(sound(0));
    webSocket.send(sound(5000));
    await vi.waitFor(() => expect(heard).toHaveLength(2));
    expect(heard).toEqual([
      { text: 'Alice was', isLast: false },
      { text: 'Alice was beginning to', isLast: false },
    ]);
    const [address, init] = vi.mocked(fakeEars).mock.calls[0] ?? [];
    expect(address).toContain('language_code=en-IN&model=saaras%3Av4');
    expect(init?.headers).toMatchObject({ upgrade: 'websocket' });
    webSocket.close();
    expect(await paidFrom('talks')).toBe(58);
  });

  it('is paid for by the minute', async () => {
    const { webSocket, heard } = await line(await person());
    for (let s = 0; s < 54; s += LIVE_PIECE) webSocket.send(sound(0));
    webSocket.send(sound(5000));
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    expect(await paidFrom('talks')).toBe(58);
    for (let s = 0; s < 2; s += LIVE_PIECE) webSocket.send(sound(0));
    await vi.waitFor(async () => expect(await paidFrom('talks')).toBe(116));
    webSocket.close();
  });

  it('says why when it ends: no money, no Saaras, or not a sound', async () => {
    const reader = await person();
    trouble.set('live', 'refused');
    expect(await (await line(reader)).closed).toEqual([LINE_REFUSED, 'failed']);
    trouble.set('live', 'unpaid');
    expect(await (await line(reader)).closed).toEqual([LINE_REFUSED, 'resting']);
    trouble.set('live', 'broken');
    const broken = await line(reader);
    broken.webSocket.send(sound(5000));
    expect(await broken.closed).toEqual([LINE_REFUSED, 'failed']);
    trouble.clear();
    for (const wrong of ['words', sound(0, 1), new Uint8Array(3).buffer]) {
      const { webSocket, closed } = await line(reader);
      webSocket.send(wrong);
      expect(await closed).toEqual([LINE_REFUSED, 'bad']);
    }
    await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:talks'`).run();
    expect(await (await line(reader)).closed).toEqual([LINE_REFUSED, 'full']);
  });

  it('is only opened from our own pages, by someone we know, for a page that is there', async () => {
    const reader = await person();
    const closed = async (path: string, who = reader) => (await line(who, path)).closed;
    expect(await closed(PATH, new Browser())).toEqual([LINE_REFUSED, 'gone']);
    expect(await closed(PATH.replace('101', '199'))).toEqual([LINE_REFUSED, 'gone']);
    expect(await closed(PATH.replace(/en$/, 'fr'))).toEqual([LINE_REFUSED, 'gone']);
    const elsewhere = { headers: { ...UPGRADE, origin: 'https://elsewhere.test' } };
    expect(await reader.status('GET', PATH, elsewhere)).toBe(404);
    expect(await reader.status('GET', PATH)).toBe(400);
    expect(fakeEars).not.toHaveBeenCalled();
  });

  it('writes nothing of it down', async () => {
    const { webSocket, heard } = await line(await person());
    webSocket.send(sound(5000));
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    webSocket.close();
    expect((await env.DB.prepare('SELECT 1 FROM book_jobs').all()).results).toEqual([]);
    expect((await env.MEDIA.list()).objects).toEqual([]);
  });
});

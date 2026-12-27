/// <reference types="vite/client" />
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import staticHeaders from '../../public/_headers?raw';
import type { Me } from '../../shared/api.ts';
import { PIECE_BYTES, VOICE_BYTES } from '../../shared/limits.ts';
import { tellingsLeft } from '../../worker/db/spending.ts';
import { SECURITY } from '../../worker/guard.ts';
import worker from '../../worker/index.ts';
import { Browser, person, told } from './helpers.ts';

const people = () => env.DB.prepare('SELECT count(*) AS n FROM people').first<number>('n');
const join = (browser: Browser, headers?: Record<string, string>) =>
  browser.send('POST', '/api/me', { json: {}, headers });

describe('the cookie', () => {
  it('can be read by no script and sent by no other site', async () => {
    const cookie = (await join(new Browser())).headers.get('set-cookie');
    expect(cookie).toMatch(
      /^__Host-bolbo=[0-9a-f]{64}; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );
  });

  it('works on http://localhost, where Safari keeps no secure cookies', async () => {
    const request = new Request('http://localhost:5173/api/me', {
      method: 'POST',
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      body: '{}',
    });
    const cookie = (await worker.fetch(request, env)).headers.get('set-cookie');
    expect(cookie).toMatch(/^bolbo=[0-9a-f]{64}; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Lax$/);
  });

  it('keeps being the same person, and a made-up one is nobody', async () => {
    const browser = await person('मीरा');
    expect(await (await join(browser)).json<Me>()).toMatchObject({ id: browser.id, name: 'मीरा' });
    browser.cookie = `__Host-bolbo=${'0'.repeat(64)}`;
    expect(await browser.read<Me | null>('/api/me')).toBeNull();
  });
});

it('sends the same security headers from the Worker as with the static files', async () => {
  const [everywhere = ''] = staticHeaders.split('\n\n');
  const listed = [...everywhere.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map(([, name = '', value]) => [
    name.toLowerCase(),
    value,
  ]);
  expect(Object.fromEntries(listed)).toEqual(SECURITY);
  for (const path of ['/api/feed', '/api/nothing', '/t/nothing']) {
    const { headers } = await new Browser().send('GET', path);
    for (const [name, value] of Object.entries(SECURITY)) expect(headers.get(name)).toBe(value);
  }
});

it('gives the page for every screen, but never in place of a file that is gone', async () => {
  const ask = async (path: string) => {
    const reply = await new Browser().send('GET', path);
    return [reply.status, reply.headers.get('content-type'), reply.headers.get('cache-control')];
  };
  for (const path of ['/me', '/read/bade-bhai-sahab/1', '/t/nothing'])
    expect(await ask(path)).toEqual([200, 'text/html; charset=utf-8', 'no-cache']);
  for (const path of ['/assets/tell-of-last-week.js', '/api/nothing'])
    expect(await ask(path)).toEqual([404, 'application/json', 'no-store']);
});

describe('a write', () => {
  it.each([
    ['another site', { origin: 'https://evil.example' }, 404],
    ['our address without the lock', { origin: 'http://bolbo.test' }, 404],
    ['a page that hides where it is', { origin: 'null' }, 404],
    ['nowhere', { origin: '' }, 404],
    ['another site that sends no Origin', { origin: '', 'sec-fetch-site': 'cross-site' }, 404],
    ['our own page without an Origin', { origin: '', 'sec-fetch-site': 'same-origin' }, 200],
  ])('from %s gets %s', async (_, headers, status) => {
    const before = await people();
    expect((await join(new Browser(), headers)).status).toBe(status);
    expect(await people()).toBe((before ?? 0) + (status === 200 ? 1 : 0));
  });

  it('is refused before it is read when it is too big', async () => {
    const browser = await person('मीरा');
    const id = await told(browser, { finished: false });
    const tooBig = { json: { name: 'x'.repeat(70_000) } };
    expect(await browser.status('PATCH', '/api/me', tooBig)).toBe(400);
    const voice = { body: new Uint8Array(VOICE_BYTES + 1) };
    expect(await browser.status('PUT', `/api/tellings/${id}/voice`, voice)).toBe(400);
    const piece = { body: new Uint8Array(PIECE_BYTES + 1) };
    expect(await browser.status('PUT', `/api/tellings/${id}/pieces/0?at=0`, piece)).toBe(400);
  });

  it('that makes no sense is "bad", whatever is wrong with it', async () => {
    const browser = await person();
    const rename = async (body: string) => {
      const headers = { 'content-type': 'application/json' };
      const reply = await browser.send('PATCH', '/api/me', { body, headers });
      return [reply.status, await reply.json()];
    };
    for (const body of [
      '{"name"',
      '[]',
      '{}',
      '{"name":"  "}',
      `{"name":"${'न'.repeat(25)}"}`,
      '{"name":"a\\u202eb"}',
    ])
      expect(await rename(body)).toEqual([400, { error: 'bad' }]);
    // The joiner inside a Hindi letter is invisible too, but it belongs there.
    expect(await rename('{"name":" लक्\u200dष्मी "}')).toEqual([
      200,
      expect.objectContaining({ name: 'लक्\u200dष्मी' }),
    ]);
  });
});

describe('from one network, in a minute', () => {
  /** The count starts again with every minute of the clock, so none may end during a test. */
  beforeEach(async () => {
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 3000) await new Promise((resolve) => setTimeout(resolve, left));
  });

  const together = async (times: number, act: () => Promise<number>) => {
    const statuses = await Promise.all(Array.from({ length: times }, act));
    return statuses.filter((status) => status !== 429).length;
  };

  it('30 new people', async () => {
    const { ip } = new Browser();
    const joined = await together(35, async () => (await join(new Browser(ip))).status);
    expect(joined).toBe(30);
    // The same home with another address is still the same home.
    expect((await join(new Browser(ip.replace('::1', ':1:2:3:4')))).status).toBe(429);
    expect((await join(new Browser())).status).toBe(200);
  });

  it('60 hearts, asks and reports', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    expect(await together(65, () => viewer.status('PUT', `/api/tellings/${id}/heart`))).toBe(60);
    expect(await viewer.status('PUT', `/api/tellings/${id}/report`)).toBe(429);
    // Reels that leave a screen are counted on their own: a whole room may be watching.
    expect(
      await viewer.status('PUT', `/api/tellings/${id}/watched`, { json: { heard: 1, followed: false } }),
    ).toBe(204);
    expect(await viewer.status('GET', `/api/tellings/${id}`)).toBe(200);
  });

  it('any heart, however many reels were watched', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    const seen = { json: { heard: 9000, followed: false } };
    expect(await together(100, () => viewer.status('PUT', `/api/tellings/${id}/watched`, seen))).toBe(100);
    expect(await viewer.status('PUT', `/api/tellings/${id}/heart`)).toBe(200);
  });

  it('120 uploads', async () => {
    const teller = await person();
    const id = await told(teller, { finished: false });
    const upload = () => teller.status('PUT', `/api/tellings/${id}/pieces/9?at=0`);
    expect(await together(125, upload)).toBe(120);
  });
});

describe('a judge', () => {
  const pot = async ({ id }: Me) =>
    env.DB.prepare('SELECT pot FROM people WHERE id=?1').bind(id).first<string>('pot');
  const joinAs = async (browser: Browser, judge: string) =>
    (await browser.send('POST', '/api/me', { json: { judge } })).json<Me>();

  it('spends from their own pot, as a new person or a known one', async () => {
    expect(await pot(await joinAs(new Browser(), 'test-judge'))).toBe('judge');
    const browser = await person();
    expect(await pot(await joinAs(browser, 'guess'))).toBe('public');
    expect(await pot(await joinAs(browser, 'test-judge'))).toBe('judge');
  });
});

it('says how many tellings are left today', async () => {
  const { id } = await person();
  const madeOn = (day: string) =>
    env.DB.prepare('UPDATE people SET made=4, day=?2 WHERE id=?1').bind(id, day).run();
  expect(await tellingsLeft(env.DB, id)).toBe(5);
  await madeOn('2026-01-01');
  expect(await tellingsLeft(env.DB, id)).toBe(5);
  await madeOn(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10));
  expect(await tellingsLeft(env.DB, id)).toBe(1);
});

it('logs which kind of address was asked for, never the one with an id in it', async () => {
  const log = vi.spyOn(console, 'log');
  const browser = await person();
  await browser.status('GET', `/api/people/${browser.id}`);
  await browser.status('PUT', `/api/tellings/${crypto.randomUUID()}/heart`);
  const steps = log.mock.calls.map(([line]) => JSON.parse(line).step);
  log.mockRestore();
  expect(steps).toEqual(['POST /api/me', 'GET /api/people/:id', 'PUT /api/tellings/:id/heart']);
});

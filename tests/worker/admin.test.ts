import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import type { AdminPage } from '../../shared/admin.ts';
import type { Me } from '../../shared/api.ts';
import { reserve } from '../../worker/db/spending.ts';
import worker from '../../worker/index.ts';
import { Browser, HOME, person, told, VOICE } from './helpers.ts';

const headers = { 'x-admin-key': 'test-admin' };
const owner = new Browser();
const look = async () => (await owner.send('GET', '/api/admin', { headers })).json<AdminPage>();
const seen = (id: string) => new Browser().status('GET', `/api/tellings/${id}`);

it('opens only with the key, and never when no key has been set', async () => {
  expect(await owner.status('GET', '/api/admin')).toBe(404);
  expect(await owner.status('GET', '/api/admin', { headers: { 'x-admin-key': 'test-admim' } })).toBe(404);
  expect(await owner.status('PUT', '/api/admin/spending', { json: { allowed: false } })).toBe(404);
  expect(await owner.status('GET', '/api/admin', { headers })).toBe(200);
  for (const ADMIN_KEY of [undefined, ''])
    for (const key of ['', 'undefined', 'test-admin']) {
      const request = new Request(`${HOME}/api/admin`, { headers: { 'x-admin-key': key } });
      expect((await worker.fetch(request, { ...env, ADMIN_KEY })).status).toBe(404);
    }
});

it('shows what waits, and a family telling only once someone reported it', async () => {
  const teller = await person('मीरा');
  const waiting = await told(teller, { audience: 'everyone', review: 'held', at: 1 });
  const showing = await told(teller, { audience: 'everyone', at: 2 });
  const family = await told(teller, { audience: 'family' });
  const reported = await told(teller, { audience: 'family', review: 'removed', at: 3 });
  const { posts } = await look();
  expect(posts.map((post) => post.id)).toEqual([waiting, reported, showing]);
  expect(posts[0]).toMatchObject({ name: 'मीरा', words: 'शब्द', reports: 0 });

  const voice = (id: string) => owner.send('GET', `/api/admin/tellings/${id}/voice`, { headers });
  expect((await (await voice(waiting)).arrayBuffer()).byteLength).toBe(VOICE.length);
  expect((await voice(family)).status).toBe(404);
  const hide = { headers, json: { review: 'removed' } };
  expect(await owner.status('PUT', `/api/admin/tellings/${family}`, hide)).toBe(404);
});

it('approves and hides posts, for good', async () => {
  const teller = await person('मीरा');
  const id = await told(teller, { audience: 'everyone', review: 'held' });
  const decide = (review: string) =>
    owner.status('PUT', `/api/admin/tellings/${id}`, { headers, json: { review } });
  expect(await decide('approved')).toBe(204);
  expect(await seen(id)).toBe(200);
  expect(await decide('removed')).toBe(204);
  await teller.send('PATCH', `/api/tellings/${id}`, { json: { audience: 'everyone' } });
  expect(await seen(id)).toBe(404);
});

it('changes the pots, and stops every paid call at once', async () => {
  const pot = async (id: string) => (await look()).pots.find((one) => one.id === id);
  const resize = { headers, json: { dayCap: 100, totalCap: 200 } };
  expect(await owner.status('PATCH', '/api/admin/pots/sarvam:judge', resize)).toBe(204);
  expect(await owner.status('PATCH', '/api/admin/pots/sarvam:nobody', resize)).toBe(404);
  expect(await reserve(env.DB, 'sarvam:judge', 90)).toBe(true);
  expect(await reserve(env.DB, 'sarvam:judge', 90)).toBe(false);
  expect(await pot('sarvam:judge')).toEqual({
    id: 'sarvam:judge',
    enabled: 1,
    dayUsed: 90,
    dayCap: 100,
    totalUsed: 90,
    totalCap: 200,
  });
  const spending = (allowed: boolean) =>
    owner.status('PUT', '/api/admin/spending', { headers, json: { allowed } });
  await spending(false);
  expect(await reserve(env.DB, 'draw:public', 1)).toBe(false);
  await spending(true);
  expect(await reserve(env.DB, 'draw:public', 1)).toBe(true);
});

it('puts the owner on the testing pot, and a judge code does not take them off it', async () => {
  const browser = await person();
  await browser.send('PUT', '/api/admin/testing', { headers });
  await env.DB.prepare(`UPDATE people SET made=9, day='2026-12-25' WHERE id=?1`).bind(browser.id).run();
  const me = await (await browser.send('POST', '/api/me', { json: { judge: 'test-judge' } })).json<Me>();
  expect(me.left).toBe(5);
  const row = await env.DB.prepare('SELECT pot FROM people WHERE id=?1').bind(browser.id).first('pot');
  expect(row).toBe('testing');
});

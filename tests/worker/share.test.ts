import { env, exports } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { trouble } from '../../worker/paid/fake.ts';
import { type Browser, HOME, person, told } from './helpers.ts';

/** While Prism thinks about a post, which can take 3 s. */

afterEach(() => trouble.clear());

const share = (teller: Browser, id: string, signal?: AbortSignal) =>
  exports.default.fetch(
    new Request(`${HOME}/api/tellings/${id}`, {
      method: 'PATCH',
      headers: { origin: HOME, cookie: teller.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ audience: 'everyone' }),
      signal,
    }),
  );

const checking = (id: string) =>
  vi.waitUntil(() =>
    env.DB.prepare(`SELECT 1 FROM jobs WHERE telling_id=?1 AND step='safe'`).bind(id).first(),
  );

it('goes on when the phone loses its connection', async () => {
  trouble.set('prism', 'slow');
  const teller = await person('मीरा');
  const id = await told(teller);
  const phone = new AbortController();
  const reply = share(teller, id, phone.signal);
  await checking(id);
  phone.abort();
  await expect(reply).rejects.toThrow();

  const audience = () =>
    env.DB.prepare('SELECT audience FROM tellings WHERE id=?1').bind(id).first<string>('audience');
  await vi.waitUntil(async () => (await audience()) === 'everyone', 5000);
});

it('keeps the name that is being checked', async () => {
  trouble.set('prism', 'slow');
  const teller = await person('मीरा');
  const id = await told(teller);
  const reply = share(teller, id);
  await checking(id);
  expect(await teller.status('PATCH', '/api/me', { json: { name: 'कोई और' } })).toBe(400);
  expect((await reply).status).toBe(200);
});

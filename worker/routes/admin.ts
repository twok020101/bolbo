import { type Context, Hono } from 'hono';
import { z } from 'zod';
import type { AdminPage, Decision, PotSize, Spending } from '../../shared/admin.ts';
import { countToday, decide, mayLook, posts } from '../db/owner.ts';
import { moveToPot } from '../db/people.ts';
import { allowSpending, pots, resizePot } from '../db/spending.ts';
import type { App } from '../env.ts';
import { folder, readJson } from '../files.ts';
import { isSecret, json, known, refuse } from '../guard.ts';

const Deciding = z.object({ review: z.enum(['approved', 'removed']) }) satisfies z.ZodType<Decision>;
const Allowing = z.object({ allowed: z.boolean() }) satisfies z.ZodType<Spending>;
const Amount = z.int().min(0).max(1_000_000);
const Resizing = z.object({ dayCap: Amount, totalCap: Amount }) satisfies z.ZodType<PotSize>;

const done = (c: Context, ok: boolean) => (ok ? c.body(null, 204) : refuse(c, 'gone'));

export const admin = new Hono<App>();

admin.use(async (c, next) => {
  const allowed = await isSecret(c.env.ADMIN_KEY, c.req.header('x-admin-key') ?? '');
  return allowed ? next() : refuse(c, 'gone');
});

admin.get('/', async (c) => {
  const [rows, purses, today] = await Promise.all([posts(c.env.DB), pots(c.env.DB), countToday(c.env.DB)]);
  const withWords = rows.map(async (row) => {
    const telling = await readJson(c.env.MEDIA, row.id, 'telling');
    return { ...row, words: telling?.words.map(({ w }) => w).join(' ') ?? '' };
  });
  const page: AdminPage = { posts: await Promise.all(withWords), pots: purses, today };
  return c.json(page);
});

admin.put('/tellings/:id', json(Deciding), async (c) =>
  done(c, await decide(c.env.DB, c.req.param('id'), c.req.valid('json').review)),
);

admin.get('/tellings/:id/voice', async (c) => {
  const id = c.req.param('id');
  const voice = (await mayLook(c.env.DB, id)) && (await c.env.MEDIA.get(`${folder(id)}voice.mp3`));
  return voice ? c.body(voice.body, 200, { 'content-type': 'audio/mpeg' }) : refuse(c, 'gone');
});

admin.patch('/pots/:id', json(Resizing), async (c) =>
  done(c, await resizePot(c.env.DB, c.req.param('id'), c.req.valid('json'))),
);

admin.put('/spending', json(Allowing), async (c) => {
  await allowSpending(c.env.DB, c.req.valid('json').allowed);
  return c.body(null, 204);
});

/** Puts the owner's own browser on the testing pot, which has no limit of tellings a day. */
admin.put('/testing', known, async (c) => {
  await moveToPot(c.env.DB, c.var.me.id, 'testing');
  return c.body(null, 204);
});

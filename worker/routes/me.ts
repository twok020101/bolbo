import { Hono } from 'hono';
import { z } from 'zod';
import type { Me } from '../../shared/api.ts';
import { NAME_LETTERS } from '../../shared/limits.ts';
import { myTellings } from '../db/lists.ts';
import { moveToPot, rename } from '../db/people.ts';
import { tellingsLeft } from '../db/spending.ts';
import { removeEverything } from '../delete.ts';
import type { App, Person } from '../env.ts';
import { isSecret, join, json, known, oneLine, refuse, toTheEnd, within } from '../guard.ts';

const Join = z.object({ judge: z.string().max(100).optional() });

const Rename = z.object({ name: oneLine(NAME_LETTERS).min(1) });

const meView = async (db: D1Database, { id, name }: Person): Promise<Me> => {
  const [tellings, left] = await Promise.all([myTellings(db, id), tellingsLeft(db, id)]);
  return { id, name, tellings, left };
};

export const me = new Hono<App>();

me.post('/', json(Join), async (c) => {
  const { judge } = c.req.valid('json');
  // Trying out judge codes counts too.
  if ((!c.var.me || judge) && !(await within(c, 'NEW_PEOPLE'))) return refuse(c, 'busy');
  const pot = judge && (await isSecret(c.env.JUDGE_CODE, judge)) ? 'judge' : 'public';
  if (c.var.me && pot === 'judge') await moveToPot(c.env.DB, c.var.me.id, pot);
  return c.json(await meView(c.env.DB, c.var.me ?? (await join(c, pot))));
});

/** Nobody yet is no mistake: whoever only wants to watch is asked nothing. */
me.get('/', async (c) => c.json(c.var.me ? await meView(c.env.DB, c.var.me) : null));

me.patch('/', known, json(Rename), async (c) => {
  const { name } = c.req.valid('json');
  if (!(await rename(c.env.DB, c.var.me.id, name))) return refuse(c, 'bad');
  return c.json(await meView(c.env.DB, { ...c.var.me, name }));
});

/** Everything they told and uploaded. The cookie stays, and so does what counts today's tellings. */
me.delete('/', toTheEnd, known, async (c) => {
  await removeEverything(c.env, c.var.me.id);
  return c.body(null, 204);
});

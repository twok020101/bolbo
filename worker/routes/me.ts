import { Hono } from 'hono';
import { z } from 'zod';
import type { Me } from '../../shared/api.ts';
import { NAME_LETTERS } from '../../shared/limits.ts';
import { myTellings } from '../db/lists.ts';
import { moveToPot, rename } from '../db/people.ts';
import { tellingsLeft } from '../db/spending.ts';
import type { App, Person } from '../env.ts';
import { isSecret, join, json, known, refuse, within } from '../guard.ts';

const Join = z.object({ judge: z.string().max(100).optional() });

/** Not control characters, or the invisible ones that turn the text around them backwards. */
const Name = z
  .string()
  .trim()
  .min(1)
  .max(NAME_LETTERS)
  .regex(/^[^\p{Cc}\u2028-\u202e\u2066-\u2069]+$/u);
const Rename = z.object({ name: Name });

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

me.get('/', known, async (c) => c.json(await meView(c.env.DB, c.var.me)));

me.patch('/', known, json(Rename), async (c) => {
  const { name } = c.req.valid('json');
  if (!(await rename(c.env.DB, c.var.me.id, name))) return refuse(c, 'bad');
  return c.json(await meView(c.env.DB, { ...c.var.me, name }));
});

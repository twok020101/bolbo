import { Hono } from 'hono';
import { z } from 'zod';
import type { Family } from '../../shared/api.ts';
import { familyTellings, familyToken, openFamily, renewFamilyToken } from '../db/family.ts';
import type { App } from '../env.ts';
import { json, known, refuse } from '../guard.ts';
import { randomToken } from '../hash.ts';

const Open = z.object({ token: z.string().min(1).max(100) });
const Link = z.object({ fresh: z.boolean() });

export const family = new Hono<App>();

family.post('/open', known, json(Open), async (c) => {
  const me = c.var.me.id;
  const teller = await openFamily(c.env.DB, me, c.req.valid('json').token);
  if (!teller) return refuse(c, 'gone');
  const opened: Family = { teller, ids: await familyTellings(c.env.DB, me, teller.id) };
  return c.json(opened);
});

family.post('/link', known, json(Link), async (c) => {
  const me = c.var.me.id;
  const unused = randomToken(16);
  if (c.req.valid('json').fresh) await renewFamilyToken(c.env.DB, me, unused);
  return c.json({ token: await familyToken(c.env.DB, me, unused) });
});

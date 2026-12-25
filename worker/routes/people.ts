import { Hono } from 'hono';
import type { PersonPage } from '../../shared/api.ts';
import { publicTellingsOf } from '../db/lists.ts';
import { follow, teller, unfollow } from '../db/people.ts';
import type { App } from '../env.ts';
import { known, myId, refuse } from '../guard.ts';
import { views } from '../views.ts';

export const people = new Hono<App>();

people.get('/:id', async (c) => {
  const found = await teller(c.env.DB, myId(c), c.req.param('id'));
  if (!found) return refuse(c, 'gone');
  const page: PersonPage = {
    teller: { id: found.id, name: found.name },
    followed: found.followed === 1,
    tellings: await views(c.env, myId(c), await publicTellingsOf(c.env.DB, found.id)),
  };
  return c.json(page);
});

people.put('/:id/follow', known, async (c) => {
  const found = await teller(c.env.DB, c.var.me.id, c.req.param('id'));
  if (!found || found.id === c.var.me.id) return refuse(c, 'gone');
  await follow(c.env.DB, c.var.me.id, found.id);
  return c.body(null, 204);
});

people.delete('/:id/follow', known, async (c) => {
  await unfollow(c.env.DB, c.var.me.id, c.req.param('id'));
  return c.body(null, 204);
});

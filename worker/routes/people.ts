import { type Context, Hono } from 'hono';
import type { PersonPage } from '../../shared/api.ts';
import { publicTellingsOf } from '../db/lists.ts';
import { follow, teller, unfollow } from '../db/people.ts';
import type { App } from '../env.ts';
import { filmBy } from '../films.ts';
import { known, myId, refuse } from '../guard.ts';
import { tellerOf, views } from '../views.ts';

export const people = new Hono<App>();

/** Someone, with these of their tellings. */
async function pageOf(c: Context<App>, person: string, tellings: Promise<string[]>) {
  const [found, ids] = await Promise.all([teller(c.env.DB, myId(c), person), tellings]);
  return (
    found && {
      teller: tellerOf(found),
      followed: found.followed === 1,
      tellings: await views(c.env, myId(c), ids),
    }
  );
}

people.get('/:id', async (c) => {
  const id = c.req.param('id');
  const page = await pageOf(c, id, publicTellingsOf(c.env.DB, id));
  return page ? c.json<PersonPage>(page) : refuse(c, 'gone');
});

/** What they told of one book, as a film: only the parts that follow each other, in that order. */
people.get('/:id/films/:story', async (c) => {
  const { id, story } = c.req.param();
  const page = await pageOf(c, id, filmBy(c.env, id, story));
  return page?.tellings.length ? c.json<PersonPage>(page) : refuse(c, 'gone');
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

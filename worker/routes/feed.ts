import { Hono } from 'hono';
import type { Feed } from '../../shared/api.ts';
import { feedRows, followedParts } from '../db/lists.ts';
import type { App, Bindings } from '../env.ts';
import { films } from '../films.ts';
import { myId } from '../guard.ts';
import { order } from '../trending.ts';
import { views } from '../views.ts';

/** This many are sent ready to play. The browser asks for the rest one by one, as they come near. */
const READY = 5;

const feedOf = async (env: Bindings, me: string, ids: string[]): Promise<Feed> => ({
  ids,
  first: await views(env, me, ids.slice(0, READY)),
});

export const feed = new Hono<App>();

feed.get('/', async (c) => c.json(await feedOf(c.env, myId(c), order(await feedRows(c.env.DB, myId(c))))));

/** Whole stories, or several parts of a book at once. */
feed.get('/films', async (c) => c.json(await films(c.env)));

/** Someone without the cookie follows nobody. */
feed.get('/following', async (c) => {
  const me = myId(c);
  return c.json(await feedOf(c.env, me, me ? await followedParts(c.env.DB, me) : []));
});

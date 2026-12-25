import { Hono } from 'hono';
import type { Feed } from '../../shared/api.ts';
import { feedRows, followedParts, type Ranked } from '../db/lists.ts';
import type { App, Bindings } from '../env.ts';
import { known, myId } from '../guard.ts';
import { views } from '../views.ts';

/** This many are sent ready to play. The browser asks for the rest one by one, as they come near. */
const READY = 5;
const MOST = 200;

/**
 * The most liked first, and in every 4th place the newest one that this person hasn't seen.
 * So a new telling is watched even before anyone has liked it.
 */
export function mix(rows: Ranked[], seen: Set<string>): string[] {
  const liked = rows.toSorted((a, b) => a.top - b.top);
  const unseen = rows.filter((row) => !seen.has(row.id)).sort((a, b) => a.new - b.new);
  const order = new Set<string>();
  const next = (from: Ranked[]) => from.find((row) => !order.has(row.id));
  while (order.size < MOST) {
    const isFourth = order.size % 4 === 3;
    const row = (isFourth && next(unseen)) || next(liked);
    if (!row) break;
    order.add(row.id);
  }
  return [...order];
}

const feedOf = async (env: Bindings, me: string, ids: string[]): Promise<Feed> => ({
  ids,
  first: await views(env, me, ids.slice(0, READY)),
});

export const feed = new Hono<App>();

feed.get('/', async (c) => {
  const { rows, seen } = await feedRows(c.env.DB, myId(c));
  return c.json(await feedOf(c.env, myId(c), mix(rows, seen)));
});

feed.get('/following', known, async (c) => {
  const { id } = c.var.me;
  return c.json(await feedOf(c.env, id, await followedParts(c.env.DB, id)));
});

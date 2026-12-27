import { useEffect, useState } from 'preact/hooks';
import type { Feed } from '../shared/api.ts';
import { api } from './api.ts';
import { fetchOpening } from './stage/stage.ts';
import { addTellings, fetchTelling, type Missing, reasonOf, tellingOf } from './tellings.ts';

/** The feed: the order of its reels, and which tellings are fetched when. */

/** A shared or new telling, then new parts from people they follow, then the rest. None of them twice. */
export const orderOf = (first: string | undefined, following: string[], rest: string[]): string[] => [
  ...new Set([...(first ? [first] : []), ...following, ...rest]),
];

const NOTHING: Feed = { ids: [], first: [] };
/** The order of the newest visit. */
let newest: string[] = [];

/** What they have just told everyone. The next visit opens with it, so that they see it among the others. */
let justPosted: string | undefined;
export const openWith = (id: string): void => {
  justPosted = id;
};

async function newOrder(shared?: string): Promise<string[]> {
  const id = shared ?? justPosted;
  const [feed, following] = await Promise.all([
    api.feed(),
    // Refused to someone without a cookie, and the feed is whole without it.
    api.following().catch(() => NOTHING),
    id && fetchTelling(id),
  ]);
  addTellings([...feed.first, ...following.first]);
  if (id === justPosted) justPosted = undefined;
  return orderOf(id, following.ids, feed.ids);
}

/**
 * Worked out once, when the feed opens. Undefined until then, and a reason if it failed. With an id, the feed opens
 * at that telling: a shared one, which comes first, or the reel they left, and then everything is where it was.
 */
export function useOrder(id?: string) {
  const [order, setOrder] = useState<string[] | Missing | undefined>(() =>
    id && newest.includes(id) ? newest : undefined,
  );
  useEffect(() => {
    if (order) return;
    let left = false;
    newOrder(id).then(
      (ids) => {
        if (left) return;
        newest = ids;
        setOrder(ids);
      },
      (error) => left || setOrder(reasonOf(error)),
    );
    return () => {
      left = true;
    };
  }, [order, id]);
  return { order, again: () => setOrder(undefined) };
}

/** The one before reel `at`, for a feed that opens in the middle, and two ahead. */
export const around = (order: string[], at: number): string[] => order.slice(Math.max(0, at - 1), at + 3);

/** Call when reel `at` has come to rest. */
export function land(order: string[], at: number): void {
  for (const next of around(order, at)) void fetchTelling(next);
  // The next reel is built by now. The one after it is not, and whoever swipes twice in a row is there at once.
  const second = order[at + 2];
  if (second) void fetchTelling(second).then(() => fetchOpening(tellingOf(second)));
}

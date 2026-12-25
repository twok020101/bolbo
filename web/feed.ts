import { useEffect, useState } from 'preact/hooks';
import type { Feed, MyTelling } from '../shared/api.ts';
import type { Story } from '../shared/story.ts';
import { api } from './api.ts';
import { allStories, storyOf } from './stories.ts';
import { addTellings, fetchTelling, type Missing, reasonOf } from './tellings.ts';

/** The feed: the order of its reels, and which tellings are fetched when. */

/** A shared telling, then new parts from people they follow, then the most liked. None of them twice. */
export const orderOf = (shared: string | undefined, following: string[], liked: string[]): string[] => [
  ...new Set([...(shared ? [shared] : []), ...following, ...liked]),
];

const NOTHING: Feed = { ids: [], first: [] };
/** The order of the newest visit. */
let newest: string[] = [];
/** The server only knows that they heard one if they tapped something on it. */
const heard = new Set<string>();

async function newOrder(id?: string): Promise<string[]> {
  const [liked, following] = await Promise.all([
    api.feed(),
    // Refused to someone without a cookie, and the feed is whole without it.
    api.following().catch(() => NOTHING),
    id && fetchTelling(id),
  ]);
  addTellings([...liked.first, ...following.first]);
  const unheard = following.ids.filter((next) => !heard.has(next));
  return orderOf(id, unheard, liked.ids);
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
  const id = order[at];
  if (id) heard.add(id);
  for (const next of around(order, at)) void fetchTelling(next);
}

/** What to read when the feed ends: the part after the newest one they told, or the start of a story. */
export function nextToRead(tellings: MyTelling[]): { story: Story; part: number } {
  const newest = tellings.find(({ replyTo }) => !replyTo);
  const told = newest && storyOf(newest.story);
  if (!newest || !told) return { story: allStories[0] as Story, part: 1 };
  return { story: told, part: newest.part < told.parts ? newest.part + 1 : 1 };
}

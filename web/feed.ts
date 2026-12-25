import { useEffect, useState } from 'preact/hooks';
import type { Feed, MyTelling, Refusal, TellingView } from '../shared/api.ts';
import type { Story } from '../shared/story.ts';
import { ApiError, api } from './api.ts';
import { newStore } from './store.ts';
import { allStories, storyOf } from './stories.ts';

/** The feed: the order of its reels, the tellings in them, and what a person does to a telling. */

/** Why there is no telling in a reel. 'reported' is what the person who reported it sees. */
export type Missing = Refusal | 'offline' | 'reported';
export type Slot = TellingView | Missing;

/** By telling id, for the whole visit: a heart is still there after swiping back. One that isn't here is on its way. */
const slots = newStore<Record<string, Slot>>({});
export const useSlots = slots.use;

export const isHere = (slot: Slot | undefined): slot is TellingView => typeof slot === 'object';

export function reasonOf(error: unknown): Refusal | 'offline' {
  if (error instanceof ApiError) return error.why;
  throw error;
}

/* The order */

/** A shared telling, then new parts from people they follow, then the most liked. None of them twice. */
export const orderOf = (shared: string | undefined, following: string[], liked: string[]): string[] => [
  ...new Set([...(shared ? [shared] : []), ...following, ...liked]),
];

const NOTHING: Feed = { ids: [], first: [] };
/** The order of the newest visit. */
let newest: string[] = [];
/** The server only knows that they heard one if they tapped something on it. */
const heard = new Set<string>();
/** Tellings that are here or on their way. */
const asked = new Set<string>();

const find = (id: string): Promise<Slot> => api.telling(id).catch(reasonOf);

async function newOrder(id?: string): Promise<string[]> {
  const [liked, following, shared] = await Promise.all([
    api.feed(),
    // Refused to someone without a cookie, and the feed is whole without it.
    api.following().catch(() => NOTHING),
    id && find(id),
  ]);
  const here: Record<string, Slot> = {};
  for (const view of [...liked.first, ...following.first]) here[view.telling.id] = view;
  if (id && shared) here[id] = shared;
  asked.clear();
  for (const known of Object.keys(here)) asked.add(known);
  slots.set(here);
  const unheard = following.ids.filter((next) => !heard.has(next));
  return orderOf(id, unheard, liked.ids);
}

/**
 * Worked out once, when the feed opens. With an id, the feed opens at that telling: either a shared one, which
 * comes first, or the reel they left, and then everything is still where it was.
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

/* The tellings */

/** What to fetch when reel `at` comes to rest: from the one before it to two ahead, without those in `have`. */
export const toFetch = (order: string[], at: number, have: Set<string>): string[] =>
  order.slice(Math.max(0, at - 1), at + 3).filter((id) => !have.has(id));

const put = (id: string, slot: Slot) => slots.set({ ...slots.get(), [id]: slot });

async function fetchTelling(id: string): Promise<void> {
  asked.add(id);
  const slot = await find(id);
  // After any other reason it is worth asking again, the next time a reel comes to rest near it.
  if (!isHere(slot) && slot !== 'gone') asked.delete(id);
  put(id, slot);
}

/** Call when a reel comes to rest. */
export function fetchNear(order: string[], at: number): void {
  const id = order[at];
  if (id) heard.add(id);
  for (const next of toFetch(order, at, asked)) void fetchTelling(next);
}

/* After the last one */

/** What to read when the feed ends: the part after the newest one they told, or the start of a story. */
export function nextToRead(tellings: MyTelling[]): { story: Story; part: number } {
  const newest = tellings.find(({ replyTo }) => !replyTo);
  const told = newest && storyOf(newest.story);
  if (!newest || !told) return { story: allStories[0] as Story, part: 1 };
  return { story: told, part: newest.part < told.parts ? newest.part + 1 : 1 };
}

/* What a person does. When it can't be done, each of these undoes what it showed and rejects with an ApiError. */

let joined: Promise<unknown> | undefined;

/** Someone who only watches has no cookie yet. */
async function asPerson<T>(act: () => Promise<T>): Promise<T> {
  joined ??= api.join();
  try {
    await joined;
  } catch (error) {
    joined = undefined;
    throw error;
  }
  return act();
}

function change(which: (view: TellingView) => boolean, news: Partial<TellingView>): void {
  const all = Object.entries(slots.get());
  slots.set(
    Object.fromEntries(
      all.map(([id, slot]) => [id, isHere(slot) && which(slot) ? { ...slot, ...news } : slot]),
    ),
  );
}

export async function heart({ telling: { id } }: TellingView, on: boolean): Promise<void> {
  const show = (news: Partial<TellingView>) => change(({ telling }) => telling.id === id, news);
  show({ hearted: on, hearts: undefined });
  try {
    show(await asPerson(() => api.heart(id, on)));
  } catch (error) {
    show({ hearted: !on });
    throw error;
  }
}

/** Shown on every telling of this teller. */
export async function follow({ teller: { id } }: TellingView, on: boolean): Promise<void> {
  const show = (followed: boolean) => change(({ teller }) => teller.id === id, { followed });
  show(on);
  try {
    await asPerson(() => api.follow(id, on));
  } catch (error) {
    show(!on);
    throw error;
  }
}

/** Lets the teller know that someone wants the next part. */
export function askNext({ telling: { id }, mine, asked: already }: TellingView): void {
  if (mine || already) return;
  asPerson(() => api.askNext(id)).then(
    () => change(({ telling }) => telling.id === id, { asked: true }),
    () => undefined, // The page opens all the same. The teller only sees one person fewer waiting.
  );
}

export async function report({ telling: { id } }: TellingView): Promise<void> {
  await asPerson(() => api.report(id));
  put(id, 'reported');
}

export async function remove({ telling: { id } }: TellingView): Promise<void> {
  await api.remove(id);
  put(id, 'gone');
}

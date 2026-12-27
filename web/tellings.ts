import type { Refusal, TellingView } from '../shared/api.ts';
import { LIKENESS } from '../shared/consent.ts';
import type { Film, Telling } from '../shared/telling.ts';
import { ApiError, api } from './api.ts';
import { meet } from './book/met.ts';
import { asPerson } from './person.ts';
import { newStore } from './store.ts';

/** Every telling of this visit, and what a person does to one. A heart is still there after swiping back. */

/** Why a telling isn't here. 'reported' is what the person who reported it sees. */
export type Missing = Refusal | 'offline' | 'reported';
export type Slot = TellingView | Missing;

/** By telling id. One that isn't in here yet is on its way. */
const slots = newStore<Record<string, Slot>>({});
export const useSlots = slots.use;

export const isHere = (slot: Slot | undefined): slot is TellingView => typeof slot === 'object';

/** Undefined while it is on its way, and when it can't be had. */
export const tellingOf = (id: string): Telling | undefined => {
  const slot = slots.get()[id];
  return isHere(slot) ? slot.telling : undefined;
};

/** For whoever catches what these functions throw. */
export function reasonOf(error: unknown): Refusal | 'offline' {
  if (error instanceof ApiError) return error.why;
  throw error;
}

/* Fetching */

/** Here, or on their way. */
const asked = new Set<string>();

const put = (id: string, slot: Slot) => {
  if (isHere(slot)) meet(slot.telling, slot.book);
  slots.set({ ...slots.get(), [id]: slot });
};

/** These came with something else, so nobody has to ask for them. */
export function addTellings(views: TellingView[]): void {
  for (const { telling, book } of views) {
    asked.add(telling.id);
    meet(telling, book);
  }
  slots.set({ ...slots.get(), ...Object.fromEntries(views.map((view) => [view.telling.id, view])) });
}

/** Does nothing if it is here already. */
export async function fetchTelling(id: string): Promise<void> {
  if (asked.has(id)) return;
  asked.add(id);
  const slot = await api.telling(id).catch(reasonOf);
  // After any other reason it is worth asking again.
  if (!isHere(slot) && slot !== 'gone') asked.delete(id);
  put(id, slot);
}

export async function familyFilm(id: string): Promise<Film> {
  const { film, book } = await api.familyVideo(id);
  if (film[0]) meet(film[0], book);
  return film;
}

/* What a person does. When it can't be done, each undoes what it showed and rejects with an ApiError. */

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

/** Lets the teller know that someone wants the next part. It never fails. */
export function askNext({ telling: { id }, mine, asked: already }: TellingView): void {
  if (mine || already) return;
  asPerson(() => api.askNext(id)).then(
    () => change(({ telling }) => telling.id === id, { asked: true }),
    () => undefined, // The page opens all the same. The teller only sees one person fewer waiting.
  );
}

/** After this many seconds someone has really watched. */
const REALLY = 3;

/** How far they got, which decides what others see. It never fails. */
export function watched({ telling: { id }, mine }: TellingView, secs: number, followed: boolean): void {
  if (mine || secs <= 0) return;
  const send = () => api.watched(id, { heard: Math.round(secs * 1000), followed });
  // Whoever leaves at once stays unknown, if they are.
  (secs < REALLY ? send() : asPerson(send)).catch(() => undefined);
}

/** Lets it speak other languages in a voice like theirs, or takes that back. */
export async function allowLikeness({ telling: { id } }: TellingView, on: boolean): Promise<void> {
  await api.allowLikeness(id, on ? LIKENESS : 0);
  change(({ telling }) => telling.id === id, { likeness: on });
}

export async function report({ telling: { id } }: TellingView): Promise<void> {
  await asPerson(() => api.report(id));
  put(id, 'reported');
}

export async function remove({ telling: { id } }: TellingView): Promise<void> {
  await api.remove(id);
  put(id, 'gone');
}

import type { TellingView } from '../shared/api.ts';
import type { Telling } from '../shared/telling.ts';
import { type Card, cards } from './db/lists.ts';
import type { Bindings } from './env.ts';
import { castAddresses, readJson } from './files.ts';

/** Puts tellings together for the screens: the saved film, with what may have changed since it was made. */

/** Null while it isn't finished. `name` is the teller's name today, not the one it was made with. */
export async function film(media: R2Bucket, id: string, name: string): Promise<Telling | null> {
  const [saved, thing, cast] = await Promise.all([
    readJson(media, id, 'telling'),
    readJson(media, id, 'thing'),
    readJson(media, id, 'cast'),
  ]);
  if (!saved) return null;
  return {
    ...saved,
    by: name,
    audio: { ...saved.audio, url: `/api/media/${id}/voice` },
    thing:
      thing?.state === 'ready' ? { ...thing, picture: `/api/media/${id}/picture` } : (thing ?? saved.thing),
    look: saved.look && { ...saved.look, cast: cast ? castAddresses(id, cast) : undefined },
  };
}

const viewOf = (card: Card, telling: Telling, me: string): TellingView => ({
  telling,
  teller: { id: card.person_id, name: card.name },
  mine: card.person_id === me,
  followed: card.followed === 1,
  hearted: card.hearted === 1,
  hearts: card.hearted ? card.hearts : undefined,
  asked: card.asked === 1,
  next: card.next ?? undefined,
  audience: card.audience,
  review: card.review,
});

/** In the order of `ids`, without those that `me` may not see or that aren't finished. */
export async function views(env: Bindings, me: string, ids: string[]): Promise<TellingView[]> {
  const found = new Map((await cards(env.DB, me, ids)).map((card) => [card.id, card]));
  const built = await Promise.all(
    ids.map(async (id) => {
      const card = found.get(id);
      const telling = card && (await film(env.MEDIA, id, card.name));
      return telling ? [viewOf(card, telling, me)] : [];
    }),
  );
  return built.flat();
}

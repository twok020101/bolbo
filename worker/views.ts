import type { BookOfTelling, Teller, TellingView } from '../shared/api.ts';
import { filmOf, nextSection } from '../shared/book.ts';
import type { Telling } from '../shared/telling.ts';
import { isUpload } from '../shared/upload.ts';
import { type Card, cards } from './db/lists.ts';
import type { Bindings } from './env.ts';
import { castAddresses, readJson } from './files.ts';
import { hasLikeness } from './make/likeness.ts';
import { isReadable } from './make/subtitles.ts';
import { bookFor } from './stories.ts';

/** Puts tellings together for the screens: the saved film, with what may have changed since it was made. */

/** Null while it isn't finished. `name` is the teller's name today, not the one it was made with. */
export async function film(media: R2Bucket, id: string, name: string): Promise<Telling | null> {
  const [saved, drawn, named, cast] = await Promise.all([
    readJson(media, id, 'telling'),
    readJson(media, id, 'thing'),
    readJson(media, id, 'named'),
    readJson(media, id, 'cast'),
  ]);
  if (!saved) return null;
  const thing = drawn ?? saved.thing;
  return {
    ...saved,
    by: name,
    audio: { ...saved.audio, url: `/api/media/${id}/voice` },
    thing: thing && {
      ...thing,
      // The first tellings were saved without it.
      name: named?.name || undefined,
      picture: thing.state === 'ready' ? `/api/media/${id}/picture` : undefined,
    },
    look: saved.look && { ...saved.look, cast: cast ? castAddresses(id, cast) : undefined },
  };
}

/** Whoever is a computer is always called one. */
export const tellerOf = ({ id, name, ai }: { id: string; name: string; ai: number }): Teller => ({
  id,
  name,
  ai: ai ? true : undefined,
});

async function viewOf(env: Bindings, card: Card, telling: Telling, me: string): Promise<TellingView> {
  const { story, part } = telling;
  // Few of those who watch may open an uploaded book, so what they need of it is beside the telling.
  const copy = await bookOf(env.MEDIA, telling);
  const book = copy ? undefined : await bookFor(env, me, story);
  const nextPart = copy ? copy.next : book && nextSection(book, part)?.n;
  const parts = book && !isUpload(story) ? filmOf(book, JSON.parse(card.told)) : [];
  return {
    telling,
    book: copy && { ...copy.book, opens: card.opens === 1 },
    teller: tellerOf({ id: card.person_id, name: card.name, ai: card.ai }),
    mine: card.person_id === me,
    followed: card.followed === 1,
    hearted: card.hearted === 1,
    readable: isReadable(telling, card.consent),
    likeness: hasLikeness(telling, card),
    hearts: card.hearted ? card.hearts : undefined,
    asked: card.asked === 1,
    // Only a telling of the very next section carries on from this one.
    next: card.next && card.next_part === nextPart ? card.next : undefined,
    film: parts.includes(part) ? parts.length : undefined,
    audience: card.audience,
    review: card.review,
  };
}

/** What others may know of an uploaded book. Undefined for one on the shelf. */
export async function bookOf(media: R2Bucket, { id, story }: Pick<Telling, 'id' | 'story'>) {
  const copy = isUpload(story) ? await readJson(media, id, 'book') : null;
  if (!copy) return;
  const { next, ...book } = copy;
  return { book: book satisfies BookOfTelling, next };
}

/** In the order of `ids`, without those that `me` may not see or that aren't finished. */
export async function views(env: Bindings, me: string, ids: string[]): Promise<TellingView[]> {
  const found = new Map((await cards(env.DB, me, ids)).map((card) => [card.id, card]));
  const built = await Promise.all(
    ids.map(async (id) => {
      const card = found.get(id);
      const telling = card && (await film(env.MEDIA, id, card.name));
      return telling ? [await viewOf(env, card, telling, me)] : [];
    }),
  );
  return built.flat();
}

import type { StoryFilm } from '../shared/api.ts';
import { filmOf } from '../shared/book.ts';
import { isUpload } from '../shared/upload.ts';
import { publicPartsOf, toldBooks } from './db/lists.ts';
import type { Bindings } from './env.ts';
import { bookFor } from './stories.ts';
import { tellerOf } from './views.ts';

/** The parts of a book that someone told everyone, one right after the other, as one film. Only of books on the shelf. */

/** On the first screen that shows them. */
const MOST = 24;

const partsOf = async (env: Bindings, story: string, told: number[]): Promise<number[]> => {
  const book = isUpload(story) ? undefined : await bookFor(env, '', story);
  return book ? filmOf(book, told) : [];
};

/** The tellings of a film, in the order of the book. Empty when there is none. */
export async function filmBy(env: Bindings, person: string, story: string): Promise<string[]> {
  const told = await publicPartsOf(env.DB, person, story);
  const parts = await partsOf(
    env,
    story,
    told.map(({ part }) => part),
  );
  return parts.flatMap((n) => told.find(({ part }) => part === n)?.id ?? []);
}

/** Those that were liked most come first, but a book comes again only after all the others. */
export async function films(env: Bindings): Promise<StoryFilm[]> {
  const rows = await toldBooks(env.DB);
  const found = await Promise.all(
    rows.map(async ({ story, told, ...teller }) => ({
      teller: tellerOf(teller),
      story,
      parts: await partsOf(env, story, JSON.parse(told)),
    })),
  );
  const books = [
    ...Map.groupBy(
      found.filter(({ parts }) => parts.length > 0),
      ({ story }) => story,
    ).values(),
  ];
  return found.flatMap((_, turn) => books.flatMap((its) => its[turn] ?? [])).slice(0, MOST);
}

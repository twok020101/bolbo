import { dropBooks, dropTalks, forgottenBooks, hideBooks, myBooks, withoutBook } from './db/books.ts';
import { dropTellings, hideTellings, neverShared, tellingsAround, withoutRow } from './db/tellings.ts';
import type { Bindings } from './env.ts';
import { removeAll, removeBookFiles, tellingsWithFiles, uploadsWithFiles } from './files.ts';
import { COOKIE_LIFE } from './guard.ts';

/** Everything that Delete and the hourly clean-up remove. */

/** Hides first, so that if a later step fails nobody can see it, and deleting again finishes the job. */
export async function removeTellings(env: Bindings, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await hideTellings(env.DB, ids);
  await Promise.all(ids.map((id) => removeAll(env.MEDIA, id)));
  await dropTellings(env.DB, ids);
}

/** For what was written while its teller may have tapped Delete. Then nothing of it may stay. */
export async function removeIfGone(env: Bindings, id: string): Promise<void> {
  const [gone] = await withoutRow(env.DB, [id]);
  if (gone) await removeAll(env.MEDIA, gone);
}

/** The same for uploaded books. Videos of them stay, with a copy of what they need. */
export async function removeBooks(env: Bindings, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await hideBooks(env.DB, ids);
  await Promise.all(ids.map((id) => removeBookFiles(env.MEDIA, id)));
  await dropBooks(env.DB);
}

/** All that someone told, with the answers to it, and all their books. What they liked stays, without a name. */
export async function removeEverything(env: Bindings, me: string): Promise<void> {
  const [tellings, books] = await Promise.all([tellingsAround(env.DB, me), myBooks(env.DB, me)]);
  // Tellings first: a book keeps its row only while there are some.
  await removeTellings(env, tellings);
  await removeBooks(
    env,
    books.map(({ id }) => id),
  );
}

const DAY = 24 * 3600_000;
const WEEK = 7 * DAY;

/**
 * Removes tellings that were never finished or shared, books that never arrived or that nobody can open any more, and
 * files left behind by a step that ended after Delete.
 */
export async function cleanUp(env: Bindings): Promise<void> {
  const { DB, MEDIA } = env;
  const start = Date.now();
  const old = await neverShared(DB, start - WEEK);
  await removeTellings(env, old);
  const books = await forgottenBooks(DB, { unfinished: start - DAY, owner: start - COOKIE_LIFE - DAY });
  await removeBooks(env, books);
  // Those whose last video has been deleted since.
  await dropBooks(DB);
  await dropTalks(DB);

  let leftovers = 0;
  for await (const folders of tellingsWithFiles(MEDIA)) {
    const gone = await withoutRow(DB, folders);
    await Promise.all(gone.map((id) => removeAll(MEDIA, id)));
    leftovers += gone.length;
  }
  for await (const folders of uploadsWithFiles(MEDIA)) {
    const gone = await withoutBook(DB, folders);
    await Promise.all(gone.map((id) => removeBookFiles(MEDIA, id)));
    leftovers += gone.length;
  }
  const counts = { old: old.length, books: books.length, leftovers };
  console.log(JSON.stringify({ step: 'clean-up', ms: Date.now() - start, ...counts }));
}

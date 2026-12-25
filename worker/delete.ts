import { dropTellings, hideTellings, neverShared, withoutRow } from './db/tellings.ts';
import type { Bindings } from './env.ts';
import { removeAll, tellingsWithFiles } from './files.ts';

/** Everything that Delete and the hourly clean-up remove. */

/** Hides first, so that if a later step fails nobody can see it, and deleting again finishes the job. */
export async function removeTellings(env: Bindings, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await hideTellings(env.DB, ids);
  await Promise.all(ids.map((id) => removeAll(env.MEDIA, id)));
  await dropTellings(env.DB, ids);
}

const WEEK = 7 * 24 * 3600_000;

/** Removes tellings that were never finished or shared, and files left behind by a step that ended after Delete. */
export async function cleanUp(env: Bindings): Promise<void> {
  const start = Date.now();
  const old = await neverShared(env.DB, start - WEEK);
  await removeTellings(env, old);
  let leftovers = 0;
  for await (const folders of tellingsWithFiles(env.MEDIA)) {
    const gone = await withoutRow(env.DB, folders);
    await Promise.all(gone.map((id) => removeAll(env.MEDIA, id)));
    leftovers += gone.length;
  }
  console.log(JSON.stringify({ step: 'clean-up', ms: Date.now() - start, old: old.length, leftovers }));
}

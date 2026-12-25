import type { Heard } from '../shared/api.ts';
import type { Cast, Line, Telling, Thing } from '../shared/telling.ts';
import type { Named } from './make/allowed.ts';
import type { Brothers, Feelings } from './make/mood.ts';
import type { BrothersSeen, InTurn } from './prompts.ts';

/** Everything someone said is a file in R2 under t/<telling id>/. Nothing of it is ever in D1 or in a log. */

/** The JSON files of a telling, and what is in each. */
type Json = {
  [piece: `piece-${number}`]: Heard;
  /** One line for each sentence, as the model chose them. The telling has the smoothed ones. */
  scenes: Line[];
  /** What the answer names. */
  named: Named;
  telling: Telling;
  thing: Thing;
  /** The chances of a yes, from Prism. */
  feelings: Feelings;
  brothers: Brothers;
  /** How the teller sees the brothers, in words. */
  seen: BrothersSeen;
  /** The ids of the characters that were drawn for this teller. Each has a picture of its own. */
  cast: string[];
  /** Whether Sarvam found nothing wrong with it. */
  safe: boolean;
};

type Binary = 'voice.mp3' | 'picture' | 'speech.mp3' | `cast-${string}`;

export const folder = (id: string) => `t/${id}/`;

export async function readJson<K extends keyof Json & string>(media: R2Bucket, id: string, name: K) {
  const file = await media.get(`${folder(id)}${name}.json`);
  return file ? file.json<Json[K]>() : null;
}

export async function writeJson<K extends keyof Json & string>(
  media: R2Bucket,
  id: string,
  name: K,
  value: Json[K],
) {
  await media.put(`${folder(id)}${name}.json`, JSON.stringify(value), {
    httpMetadata: { contentType: 'application/json' },
  });
}

/** Written once: false when it was already there. */
export async function writeOnce(media: R2Bucket, id: string, name: Binary, body: ArrayBuffer, type: string) {
  const saved = await media.put(`${folder(id)}${name}`, body, {
    httpMetadata: { contentType: type },
    onlyIf: { etagDoesNotMatch: '*' },
  });
  return saved !== null;
}

/** Keeps the first value and returns it, so that two requests at once get the same answer. */
export async function writeJsonOnce<K extends keyof Json & string>(
  media: R2Bucket,
  id: string,
  name: K,
  value: Json[K],
): Promise<Json[K]> {
  const saved = await media.put(`${folder(id)}${name}.json`, JSON.stringify(value), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: { etagDoesNotMatch: '*' },
  });
  return saved ? value : ((await readJson(media, id, name)) ?? value);
}

/**
 * What was made for everyone who reads a book is under b/<book id>/. Each name ends in a hash of the text it was made
 * from, so a book that is corrected or cut again never gets what no longer fits.
 */
type BookJson = {
  /** One piece of a page in another language, line by line. Null where the model mixed them up. */
  [piece: `page-${string}`]: InTurn;
  /** What a word means in one sentence. */
  [meaning: `word-${string}`]: string;
};

export async function readForAll<K extends keyof BookJson & string>(media: R2Bucket, book: string, name: K) {
  const file = await media.get(`b/${book}/${name}.json`);
  return file ? file.json<BookJson[K]>() : null;
}

export async function saveForAll<K extends keyof BookJson & string>(
  media: R2Bucket,
  book: string,
  name: K,
  value: BookJson[K],
): Promise<BookJson[K]> {
  await media.put(`b/${book}/${name}.json`, JSON.stringify(value), {
    httpMetadata: { contentType: 'application/json' },
  });
  return value;
}

export async function readFile(media: R2Bucket, id: string, name: Binary): Promise<ArrayBuffer | null> {
  const file = await media.get(`${folder(id)}${name}`);
  return file ? file.arrayBuffer() : null;
}

/** Copies a file from one telling to another. False when there is none. */
export async function copyFile(media: R2Bucket, name: Binary, from: string, to: string): Promise<boolean> {
  const file = await media.get(`${folder(from)}${name}`);
  if (!file) return false;
  const type = file.httpMetadata?.contentType ?? 'image/jpeg';
  await writeOnce(media, to, name, await file.arrayBuffer(), type);
  return true;
}

/** Where the pictures of these characters are, for the browser. */
export const castAddresses = (id: string, characters: string[]): Cast =>
  Object.fromEntries(characters.map((character) => [character, `/api/media/${id}/cast-${character}`]));

export async function removeAll(media: R2Bucket, id: string) {
  let cursor: string | undefined;
  do {
    const page = await media.list({ prefix: folder(id), cursor });
    if (page.objects.length) await media.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/** The ids of every telling that has files, a page at a time. */
export async function* tellingsWithFiles(media: R2Bucket): AsyncGenerator<string[]> {
  let cursor: string | undefined;
  do {
    const page = await media.list({ prefix: 't/', delimiter: '/', cursor });
    yield page.delimitedPrefixes.map((prefix) => prefix.slice('t/'.length, -1));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

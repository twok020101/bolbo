import type { BookOfTelling, Heard } from '../shared/api.ts';
import type { Book, Chapter } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import type { Character, Cue, Guest, Person, Stage } from '../shared/story.ts';
import type { Cast, Line, Subtitles, Telling, Thing } from '../shared/telling.ts';
import type { Named } from './make/allowed.ts';
import type { Brothers, Feelings } from './make/mood.ts';
import type { Checked } from './make/tellable.ts';
import type { Sorted } from './prompts/book.ts';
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
  /** The same in another language, such as subtitles-en. */
  [subtitles: `subtitles-${string}`]: Subtitles;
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
  /** Only of an uploaded book: what others may know of it, and the number of the section after this one. */
  book: BookOfTelling & { next?: number };
};

type Binary = 'voice.mp3' | `voice-${Language}.mp3` | 'picture' | 'speech.mp3' | `cast-${string}`;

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
 * Whatever belongs to a book is under b/<book id>/. For a book on the shelf that is only what was made for everyone who
 * reads it. What was made from its text has a hash of that text in its name, so a book that is corrected or cut again
 * never gets what no longer fits.
 */
type BookJson = {
  /** One piece of a page in another language, line by line. Null where the model mixed them up. */
  [piece: `page-${string}`]: InTurn;
  /** Its lines that still held English words, once more. Null where that didn't help. */
  [rest: `rest-${string}`]: InTurn;
  /** What a word means in one sentence. */
  [meaning: `word-${string}`]: string;

  /** What each passage of a chapter is about, for questions: the bytes of `packed` as base64. */
  [vectors: `vectors-${string}`]: string;

  /* Only of an uploaded book: the same files that a book on the shelf has in stories/<id>/. */
  book: Book;
  [chapter: `chapter-${number}`]: Chapter;
  /** Written once the section is prepared. It can be told from then on. */
  [cue: `cue-${number}`]: Cue;
  [stage: `stage-${number}`]: Stage;
  cast: Character[];
  /** Who can be talked with after this section. Nobody is an answer too. */
  [guests: `guests-${number}`]: Guest[];

  /* What we know of it from Sarvam. */
  kind: Sorted;
  /** Everyone so far, and the chapters where we have looked. */
  people: { in: number[]; all: Person[] };
  [check: `check-${number}`]: Checked;
  /** The answer to one question about its text, in the shape that the question has. */
  [answer: `said-${string}`]: unknown;
};

const bookFolder = (book: string) => `b/${book}/`;

export async function readBookFile<K extends keyof BookJson & string>(
  media: R2Bucket,
  book: string,
  name: K,
) {
  const file = await media.get(`${bookFolder(book)}${name}.json`);
  return file ? file.json<BookJson[K]>() : null;
}

export async function saveBookFile<K extends keyof BookJson & string>(
  media: R2Bucket,
  book: string,
  name: K,
  value: BookJson[K],
): Promise<BookJson[K]> {
  await media.put(`${bookFolder(book)}${name}.json`, JSON.stringify(value), {
    httpMetadata: { contentType: 'application/json' },
  });
  return value;
}

/** A piece of the book, read aloud. Its name has a hash of what it says. */
export async function readSound(media: R2Bucket, book: string, name: `aloud-${string}`) {
  const file = await media.get(`${bookFolder(book)}${name}.mp3`);
  return file ? file.arrayBuffer() : null;
}

export async function saveSound(media: R2Bucket, book: string, name: `aloud-${string}`, mp3: ArrayBuffer) {
  await media.put(`${bookFolder(book)}${name}.mp3`, mp3, { httpMetadata: { contentType: 'audio/mpeg' } });
}

/** The numbers of the chapters or cues that an uploaded book has, and how many bytes they take together. */
export async function numbered(media: R2Bucket, book: string, kind: 'chapter' | 'cue') {
  const prefix = `${bookFolder(book)}${kind}-`;
  const files = await everyFile(media, prefix);
  return {
    numbers: new Set(files.map(({ key }) => Number.parseInt(key.slice(prefix.length), 10))),
    bytes: files.reduce((sum, { size }) => sum + size, 0),
  };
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

async function everyFile(media: R2Bucket, prefix: string): Promise<R2Object[]> {
  const files: R2Object[] = [];
  let cursor: string | undefined;
  do {
    const page = await media.list({ prefix, cursor });
    files.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return files;
}

async function removeFiles(media: R2Bucket, prefix: string) {
  const keys = (await everyFile(media, prefix)).map(({ key }) => key);
  // R2 deletes at most 1,000 at a time.
  for (let i = 0; i < keys.length; i += 1000) await media.delete(keys.slice(i, i + 1000));
}

export const removeAll = (media: R2Bucket, id: string) => removeFiles(media, folder(id));
/** Those in other languages. The teller's own is voice.mp3. */
/** Those in other languages, or only the one in `lang`. */
export const removeVoices = (media: R2Bucket, id: string, lang: Language | '' = '') =>
  removeFiles(media, `${folder(id)}voice-${lang}`);
export const removeTranslations = (media: R2Bucket, id: string) =>
  Promise.all([removeVoices(media, id), removeFiles(media, `${folder(id)}subtitles-`)]);
export const removeBookFiles = (media: R2Bucket, book: string) => removeFiles(media, bookFolder(book));

/** The names of the folders right under this one that start with `start`, a page at a time. */
async function* foldersIn(media: R2Bucket, parent: string, start = ''): AsyncGenerator<string[]> {
  let cursor: string | undefined;
  do {
    const page = await media.list({ prefix: parent + start, delimiter: '/', cursor });
    yield page.delimitedPrefixes.map((folder) => folder.slice(parent.length, -1));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/** The ids of every telling, and of every uploaded book, that has files. */
export const tellingsWithFiles = (media: R2Bucket) => foldersIn(media, 't/');
export const uploadsWithFiles = (media: R2Bucket) => foldersIn(media, 'b/', 'u_');

import type { Heard } from '../shared/api.ts';
import type { Line, Telling, Thing } from '../shared/telling.ts';

/** Everything someone said is a file in R2 under t/<telling id>/. Nothing of it is ever in D1 or in a log. */

/** The JSON files of a telling, and what is in each. */
type Json = {
  [piece: `piece-${number}`]: Heard;
  scenes: Line[];
  telling: Telling;
  thing: Thing;
};

type Binary = 'voice.mp3' | 'picture' | 'speech.mp3';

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

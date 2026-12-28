import type { Telling, Word } from '../../shared/telling.ts';
import type { TellingRow } from '../db/common.ts';
import { forgetTranslations } from '../db/spending.ts';
import type { Bindings } from '../env.ts';
import { readJson, removeTranslations, writeJson } from '../files.ts';
import { Refused } from '../refused.ts';
import { between } from './sentences.ts';

/**
 * Speech to text misspells names, and the captions and all their translations are made from what it heard. Only of an AI
 * storyteller do we know what was really said: it comes from a script. The times stay as they were heard.
 */

/** Before the scenes are matched. */
export async function correctPiece(env: Bindings, id: string, n: number, words: Word[]): Promise<void> {
  const heard = await readJson(env.MEDIA, id, `piece-${n}`);
  if (!heard) throw new Refused('gone');
  await writeJson(env.MEDIA, id, `piece-${n}`, { ...heard, words });
}

/** Once the video is made. What it says in other languages is made again from the right words. */
export async function correctTelling(env: Bindings, { id }: TellingRow, words: Word[]): Promise<void> {
  const telling = await readJson(env.MEDIA, id, 'telling');
  if (!telling) throw new Refused('gone');
  if (words.length < telling.lines.length) throw new Refused('bad');
  await writeJson(env.MEDIA, id, 'telling', {
    ...telling,
    words: between(words, 0, telling.audio.secs),
    lines: linesOver(telling, words),
  });
  await removeTranslations(env.MEDIA, id);
  await forgetTranslations(env.DB, id);
}

/** The same scenes at the same times. Each has at least one word. */
function linesOver({ words: old, lines }: Telling, words: Word[]): Telling['lines'] {
  let from = 0;
  return lines.map(({ scene }, i) => {
    const until = old[lines[i + 1]?.from ?? old.length]?.s ?? Number.POSITIVE_INFINITY;
    const last = words.length - lines.length + i;
    const line = { from, to: from, scene };
    for (let next = from + 1; next <= last; next++) {
      const { s, e } = words[next] ?? { s: until, e: until };
      if ((s + e) / 2 >= until) break;
      line.to = next;
    }
    from = line.to + 1;
    return line;
  });
}

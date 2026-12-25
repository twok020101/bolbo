import type { Cue } from '../../shared/story.ts';
import { type Line, TELLER, type Word } from '../../shared/telling.ts';
import { isUpload } from '../../shared/upload.ts';
import { readJson, writeJson } from '../files.ts';
import type { Work } from '../paid/index.ts';
import { whichScenes } from '../prompts.ts';
import { askEither } from './ask.ts';
import { linesByKeywords } from './keywords.ts';
import { splitSentences } from './sentences.ts';

/** Every word of the telling that was heard, in order. Pieces that failed are missing. */
export async function wordsOf({ env, telling }: Work, pieces: number): Promise<Word[]> {
  const heard = await Promise.all(
    Array.from({ length: pieces }, (_, n) => readJson(env.MEDIA, telling.id, `piece-${n}`)),
  );
  return heard.flatMap((piece) => piece?.words ?? []);
}

/** Finds the scene that each sentence tells, and saves it. */
export async function matchScenes(work: Work & { cue: Cue }, words: Word[]): Promise<Line[]> {
  const { env, telling, cue } = work;
  if (!words.length) return [];

  const sentences = splitSentences(words);
  const save = async (lines: Line[]) => {
    await writeJson(env.MEDIA, telling.id, 'scenes', lines);
    return lines;
  };
  const saved = async () => {
    const lines = await readJson(env.MEDIA, telling.id, 'scenes');
    // A piece that arrived late changes the word numbers, so older lines no longer fit.
    return lines?.at(-1)?.to === words.length - 1 ? lines : null;
  };
  const question = whichScenes(
    cue,
    sentences.map(({ text }) => text),
    isUpload(telling.story),
  );
  const lines = await askEither(work, 'scenes', question, saved, (answer) =>
    save(sentences.map(({ from, to }, i) => ({ from, to, scene: answer[`line_${i + 1}`] ?? TELLER }))),
  );
  return lines ?? save(linesByKeywords(words, cue.scenes));
}

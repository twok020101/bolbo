import type { MakeTelling } from '../../shared/api.ts';
import { shiftWords } from '../../shared/cut.ts';
import { ANSWER_PIECE } from '../../shared/limits.ts';
import type { Cue } from '../../shared/story.ts';
import { ANSWER, type Line, type Telling, type Word } from '../../shared/telling.ts';
import { isUpload } from '../../shared/upload.ts';
import { folder, readJson, writeJsonOnce } from '../files.ts';
import type { Work } from '../paid/index.ts';
import { copyBook } from '../uploads.ts';
import { NOTHING } from './allowed.ts';
import { linesByKeywords } from './keywords.ts';
import { languageOf } from './language.ts';
import { lookOf, PLAIN } from './look.ts';
import { matchScenes, wordsOf } from './scenes.ts';
import { spread, textOf } from './sentences.ts';
import { findThing } from './thing.ts';
import { watchable, withoutWords } from './watchable.ts';

/** People are looking at an empty stage while this runs, so no model gets longer. In seconds. */
const PATIENCE = 3;

/** Puts the finished telling together. It is written once: the same request again returns the same telling. */
export async function makeTelling(
  work: Work & { cue: Cue },
  by: string,
  made: MakeTelling,
): Promise<Telling> {
  const { env, telling, cue } = work;
  const { id, story } = telling;
  const saved = await readJson(env.MEDIA, id, 'telling');
  if (saved) return saved;

  // Before the telling itself, so that nobody ever gets one without the other.
  if (isUpload(story)) await copyBook(env, telling, cue);
  const { cuts, secs, loud, answerAt, answerText, text } = made;
  const end = answerAt ?? secs;
  const heard = text ? spread(text, 0, end) : await wordsOf(work, made.pieces);
  const answer = answerText
    ? spread(answerText, end, secs)
    : shiftWords((await readJson(env.MEDIA, id, `piece-${ANSWER_PIECE}`))?.words ?? [], cuts);
  const [matched, look, named, speech] = await Promise.all([
    inTime(matchScenes(work, heard), () => linesByKeywords(heard, cue.scenes)),
    inTime(lookOf(work, textOf(heard)), () => PLAIN),
    inTime(findThing(work, textOf(answer)), () => NOTHING),
    env.MEDIA.head(`${folder(id)}speech.mp3`),
  ]);

  // Typed words already have their final times. A family answer has no telling in front of it.
  const words = text ? heard : shiftWords(heard, cuts);
  const told = telling.reply_to ? { words: [], lines: [] } : tell(words, matched, cue, end);
  const film = addAnswer(told, answer, answerAt, secs);
  return writeJsonOnce(env.MEDIA, id, 'telling', {
    v: 1,
    id,
    story,
    part: telling.part,
    lang: languageOf(textOf(film.words)),
    by,
    audio: {
      url: `/api/media/${id}/voice`,
      secs,
      voice: text ? 'none' : speech ? 'bolbo' : 'own',
      loud,
    },
    ...film,
    answerAt,
    look: telling.reply_to ? undefined : look,
    thing: named.said ? { said: named.said, state: 'drawing' } : undefined,
  });
}

/** What the model finds, or something simpler if that takes too long. */
const inTime = <T>(result: Promise<T>, otherwise: () => T): Promise<T> =>
  Promise.race([
    result,
    new Promise<void>((resolve) => setTimeout(resolve, PATIENCE * 1000)).then(otherwise),
  ]);

type Film = Pick<Telling, 'words' | 'lines'>;

function tell(words: Word[], matched: Line[], cue: Cue, end: number): Film {
  const scenes = cue.scenes.map(({ id }) => id);
  if (!words.length) return withoutWords(scenes, end);
  const kept = between(words, 0, end);
  return { words: kept, lines: watchable(matched, kept, scenes, end) };
}

/** The answer is always the last line. If it wasn't understood, that line has one empty word. */
function addAnswer({ words, lines }: Film, answer: Word[], answerAt: number | undefined, secs: number): Film {
  if (answerAt === undefined) return { words, lines };
  const said = answer.length ? between(answer, answerAt, secs) : [{ w: '', s: answerAt, e: secs }];
  const from = words.length;
  return {
    words: [...words, ...said],
    lines: [...lines, { from, to: from + said.length - 1, scene: ANSWER }],
  };
}

/** Speech to text can be a little off, and no word may reach into the next part. Rounded to milliseconds. */
function between(words: Word[], from: number, to: number): Word[] {
  const tidy = (time: number) => Math.round(Math.min(Math.max(time, from), to) * 1000) / 1000;
  return words.map(({ w, s, e }) => ({ w, s: tidy(s), e: tidy(e) }));
}

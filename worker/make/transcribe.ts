import type { Heard } from '../../shared/api.ts';
import { isFiller } from '../../shared/cut.ts';
import { ANSWER_PIECE } from '../../shared/limits.ts';
import type { Part } from '../../shared/story.ts';
import type { Word } from '../../shared/telling.ts';
import { readJson, writeJson } from '../files.ts';
import { PRICE, paid, type Work } from '../paid/index.ts';
import { type SpokenWord, transcribe } from '../paid/sarvam.ts';
import { orNull } from '../refused.ts';

/** Encoding to MP3 puts this much silence in front of a piece. In seconds, measured on a computer. */
const MP3_DELAY = 0.069;
/** The longest that a word without a time can be. In seconds. */
const LONGEST_GUESS = 0.6;

/** `at` is where the piece starts in the recording, `secs` is how long it is. */
export type Piece = { n: number; at: number; secs: number; mp3: ArrayBuffer };

/** Turns one piece of the recording into captions, and finds the fillers in it. */
export function hear(work: Work & { part: Part }, { n, at, secs, mp3 }: Piece): Promise<Heard> {
  const { env, telling, part } = work;
  // A name from the story could turn up in the answer without having been said.
  const names = n === ANSWER_PIECE ? [] : part.names;
  return paid(work, {
    name: `piece:${n}`,
    price: PRICE.hear,
    saved: () => readJson(env.MEDIA, telling.id, `piece-${n}`),
    run: async (ticket) => {
      const [said, exactly] = await Promise.all([
        transcribe(ticket, mp3, 'codemix', names),
        // Without this one a few more fillers stay in the voice.
        transcribe(ticket, mp3, 'verbatim', names).catch(orNull),
      ]);
      const heard: Heard = {
        words: inRecording(said, at, secs).filter(({ w }) => !isFiller(w)),
        fillers: inRecording((exactly ?? said).filter(isTimed), at, secs)
          .filter(({ w }) => isFiller(w))
          .map(({ s, e }) => [s, e]),
      };
      await writeJson(env.MEDIA, telling.id, `piece-${n}`, heard);
      return heard;
    },
  });
}

const isTimed = ({ start, end }: SpokenWord) => start !== null && end !== null;

/** Moves words from the time in their piece to the time in the recording. */
export function inRecording(spoken: SpokenWord[], at: number, secs: number): Word[] {
  const moved = (time: number) => at + Math.max(0, time - MP3_DELAY);
  const words: Word[] = [];
  for (const [i, { text, start, end }] of spoken.entries()) {
    const before = words.at(-1)?.e ?? at;
    if (start !== null && end !== null) {
      words.push({ w: text, s: moved(start), e: moved(end) });
      continue;
    }
    // Words without a time share the gap up to the next word that has one.
    const next = spoken.findIndex((word, j) => j > i && word.start !== null);
    const until = next < 0 ? at + secs : moved(spoken[next]?.start ?? 0);
    const share = Math.max(0, until - before) / ((next < 0 ? spoken.length : next) - i);
    words.push({ w: text, s: before, e: before + Math.min(share, LONGEST_GUESS) });
  }
  return words;
}

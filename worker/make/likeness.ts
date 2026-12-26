import { hasOwnVoice, LIKENESS } from '../../shared/consent.ts';
import type { Language } from '../../shared/languages.ts';
import { SAMPLE } from '../../shared/limits.ts';
import type { Subtitles, Telling, Word } from '../../shared/telling.ts';
import { type TellingRow, today } from '../db/common.ts';
import { forgetVoices } from '../db/spending.ts';
import { allowLikeness, rowOf } from '../db/tellings.ts';
import type { Bindings } from '../env.ts';
import { folder, readFile, readJson, removeVoices, writeOnce } from '../files.ts';
import { cutMp3, joinMp3s } from '../mp3.ts';
import { paid, priceOfVoice } from '../paid/index.ts';
import { speakLike } from '../paid/sarvam.ts';
import type { Ticket } from '../paid/ticket.ts';
import { Refused } from '../refused.ts';
import { languageOf } from './language.ts';
import { splitSentences, textOf } from './sentences.ts';
import { isReadable, isToldIn, makeSubtitles } from './subtitles.ts';

/**
 * A telling in another language, in a voice like its teller's. It says the captions, each at the time of the original,
 * so the puppets, the words and the music stay as they are.
 */

/** In seconds. Single sentences sound worse, and get a shorter sample. Longer ones drift away from the puppets. */
const BREATH = 8;
/** Letters in one request. */
const MOST_LETTERS = 1000;
/** Before the next one starts, in seconds. */
const REST = 0.15;
/** A Worker may wait for six replies at once. */
const AT_ONCE = 6;

/** Only their own voice, and only if they said so. A typed telling has Bolbo's voice. */
export const hasLikeness = (
  telling: Telling,
  { consent, likeness }: Pick<TellingRow, 'consent' | 'likeness'>,
) => likeness > 0 && hasOwnVoice(telling) && isReadable(telling, consent);

/** False when it can't have one. Taking it back deletes the voices that were made. */
export async function setLikeness(env: Bindings, row: TellingRow, isAllowed: boolean): Promise<boolean> {
  const telling = await readJson(env.MEDIA, row.id, 'telling');
  if (!telling || !row.ms || !hasLikeness(telling, { ...row, likeness: LIKENESS })) return false;
  await allowLikeness(env.DB, row.id, isAllowed ? LIKENESS : 0);
  if (!isAllowed) await dropVoices(env, row.id);
  return true;
}

async function dropVoices(env: Bindings, id: string): Promise<void> {
  await removeVoices(env.MEDIA, id);
  await forgetVoices(env.DB, id);
}

/** Makes it once for everyone. Refuses when its teller hasn't allowed it. */
export async function makeVoice(env: Bindings, row: TellingRow, lang: Language): Promise<void> {
  const telling = await readJson(env.MEDIA, row.id, 'telling');
  if (!telling || !hasLikeness(telling, row) || isToldIn(telling, lang)) throw new Refused('gone');
  const breaths = breathsOf(await makeSubtitles(env, row, lang), telling.audio.secs);
  const file = `voice-${lang}.mp3` as const;
  // Making the captions takes a while. Nothing of their voice goes out once they have taken it back.
  if (!(await isAllowed(env, row.id))) throw new Refused('gone');

  await paid(
    { env, telling: row, pots: ['voices'] },
    {
      // It is for everyone, so three failures only stop it for today.
      name: `voice-${lang}:${today()}`,
      price: priceOfVoice(breaths.reduce((sum, { text }) => sum + text.length, 0)),
      saved: async () => (await env.MEDIA.head(folder(row.id) + file)) && true,
      run: async (ticket) => {
        const voice = await readFile(env.MEDIA, row.id, 'voice.mp3');
        if (!voice) throw new Refused('gone');
        const mp3 = await sayAll(ticket, breaths, new Uint8Array(voice), telling);
        await writeOnce(env.MEDIA, row.id, file, mp3, 'audio/mpeg');
        return true;
      },
    },
  );
  // Or while it was made.
  if (!(await isAllowed(env, row.id))) await dropVoices(env, row.id);
}

/** False too when the telling is gone. */
const isAllowed = async ({ DB }: Bindings, id: string) => ((await rowOf(DB, id))?.likeness ?? 0) > 0;

type Breath = { text: string; at: number; until: number };

/** Whole sentences, together until they are long enough. Each ends where the next one starts. */
export function breathsOf({ words }: Pick<Subtitles, 'words'>, secs: number): Breath[] {
  const breaths: Word[][] = [];
  for (const { from, to } of splitSentences(words, Number.POSITIVE_INFINITY)) {
    const sentence = words.slice(from, to + 1);
    const last = breaths.at(-1);
    const start = sentence[0]?.s ?? 0;
    // The last one has until the end.
    if (last && (start - (last[0]?.s ?? 0) < BREATH || secs - start < BREATH)) last.push(...sentence);
    else breaths.push(sentence);
  }
  return breaths.map((said, i) => ({
    text: textOf(said).slice(0, MOST_LETTERS),
    at: said[0]?.s ?? 0,
    until: breaths[i + 1]?.[0]?.s ?? secs,
  }));
}

async function sayAll(ticket: Ticket, breaths: Breath[], voice: Uint8Array, { words, audio }: Telling) {
  const clips: { at: number; mp3: ArrayBuffer }[] = [];
  const left = breaths.entries();
  const work = async () => {
    for (const [i, { text, at, until }] of left) {
      const most = Math.max(SAMPLE.least, until - at - REST);
      // From their first word on. Sarvam lets a clip be as long as its sample, whatever `most` says.
      const sample = cutMp3(voice, words[0]?.s ?? 0, Math.min(SAMPLE.most, most));
      if (!sample) throw new Refused('failed', 'their voice is not an MP3');
      // A sentence without a translation is said as it was.
      clips[i] = { at, mp3: await speakLike(ticket, sample, { text, language: languageOf(text), most }) };
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const mp3 = joinMp3s(clips, audio.secs);
  if (!mp3) throw new Refused('failed', 'no sound came back');
  return mp3;
}

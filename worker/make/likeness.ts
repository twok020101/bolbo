import { hasOwnVoice, LIKENESS } from '../../shared/consent.ts';
import type { Language } from '../../shared/languages.ts';
import { SAMPLE } from '../../shared/limits.ts';
import type { Subtitles, Telling, Word } from '../../shared/telling.ts';
import { type TellingRow, today } from '../db/common.ts';
import { aiVoiceOf } from '../db/people.ts';
import { forgetVoices } from '../db/spending.ts';
import { allowLikeness, rowOf } from '../db/tellings.ts';
import type { Bindings } from '../env.ts';
import { folder, readFile, readJson, removeVoices, writeOnce } from '../files.ts';
import { cutMp3, joinMp3s, secondsOfSound } from '../mp3.ts';
import { paid, priceOfVoice } from '../paid/index.ts';
import { readAloud, timeFor } from '../paid/sarvam.ts';
import type { Ticket } from '../paid/ticket.ts';
import { Refused } from '../refused.ts';
import { languageIn } from './language.ts';
import { PATIENCE, sayRight } from './say-right.ts';
import { splitSentences, textOf } from './sentences.ts';
import { isReadable, isToldIn, makeSubtitles } from './subtitles.ts';

/**
 * A telling in another language, in a voice like its teller's. It says the captions, each at the time of the original,
 * so the puppets, the words and the music stay as they are. An AI storyteller has the same Sarvam voice in every language.
 */

/** In seconds. Single sentences sound worse, and get a shorter sample. Longer ones drift away from the puppets. */
const BREATH = 8;
/** Letters in one request. */
const MOST_LETTERS = 1000;
/** Before the next one starts, in seconds. */
const REST = 0.15;
/** A Worker may wait for six replies at once. */
const AT_ONCE = 6;

/** Only if they said so, which `setLikeness` lets them do only for a voice of their own. */
export const hasLikeness = (
  telling: Telling,
  { consent, likeness }: Pick<TellingRow, 'consent' | 'likeness'>,
) => likeness > 0 && isReadable(telling, consent);

/** False when it can't have one, such as a typed telling, which has Bolbo's voice. Taking it back deletes the voices that were made. */
export async function setLikeness(env: Bindings, row: TellingRow, isAllowed: boolean): Promise<boolean> {
  const telling = await readJson(env.MEDIA, row.id, 'telling');
  if (!telling || !row.ms || !hasLikeness(telling, { ...row, likeness: LIKENESS })) return false;
  if (!hasOwnVoice(telling) && !(await aiVoiceOf(env.DB, row.person_id))) return false;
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
  const letters = breaths.reduce((sum, { text }) => sum + text.length, 0);
  const speaker = await aiVoiceOf(env.DB, row.person_id);
  const file = `voice-${lang}.mp3` as const;
  // Making the captions takes a while. Nothing of their voice goes out once they have taken it back.
  if (!(await isAllowed(env, row.id))) throw new Refused('gone');

  await paid(
    { env, telling: row, pots: ['voices'] },
    {
      // It is for everyone, so three failures only stop it for today.
      name: `voice-${lang}:${today()}`,
      // What an AI storyteller says too slowly is said once more. A copied voice may need three tries, and Saaras listens
      // to each, for a quarter of the price.
      price: priceOfVoice(letters, speaker ? 2 : 4),
      counts: true,
      saved: async () => (await env.MEDIA.head(folder(row.id) + file)) && true,
      run: async (ticket) => {
        const say = speaker ? sayAs(ticket, speaker) : await sayLike(ticket, env, telling);
        const mp3 = await sayAll(breaths, lang, telling.audio.secs, say);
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

/** One breath aloud. It has `most` seconds until the next one. */
type Say = (text: string, language: string, most: number) => Promise<ArrayBuffer>;

/** In a voice like the teller's. */
async function sayLike(ticket: Ticket, env: Bindings, { id, words }: Telling): Promise<Say> {
  const voice = await readFile(env.MEDIA, id, 'voice.mp3');
  if (!voice) throw new Refused('gone');
  const start = Date.now();
  return (text, language, time) => {
    const most = timeFor(text, time);
    // From their first word on. Sarvam lets a clip be as long as its sample, whatever `most` says.
    const sample = cutMp3(new Uint8Array(voice), words[0]?.s ?? 0, Math.min(SAMPLE.most, most));
    if (!sample) throw new Refused('failed', 'their voice is not an MP3');
    return sayRight(ticket, sample, { text, language, most }, start + PATIENCE);
  };
}

/** Faster than this is hard to follow. */
const FASTEST = 1.5;

/** In the voice of an AI storyteller: once more, and faster, when it takes too long. */
const sayAs =
  (ticket: Ticket, speaker: string): Say =>
  async (text, language, most) => {
    const mp3 = await readAloud(ticket, text, language, { speaker });
    const pace = secondsOfSound(mp3) / most;
    if (pace <= 1) return mp3;
    return readAloud(ticket, text, language, { speaker, pace: Math.min(FASTEST, Math.ceil(pace * 20) / 20) });
  };

async function sayAll(breaths: Breath[], lang: Language, secs: number, say: Say) {
  const clips: { at: number; mp3: ArrayBuffer }[] = [];
  const left = breaths.entries();
  const work = async () => {
    for (const [i, { text, at, until }] of left) {
      // A sentence without a translation is said as it was.
      clips[i] = { at, mp3: await say(text, languageIn(lang, text), until - at - REST) };
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const mp3 = joinMp3s(clips, secs);
  if (!mp3) throw new Refused('failed', 'no sound came back');
  return mp3;
}

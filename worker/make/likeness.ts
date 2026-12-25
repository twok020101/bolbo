import { LIKENESS } from '../../shared/consent.ts';
import type { Language } from '../../shared/languages.ts';
import type { Subtitles, Telling, Word } from '../../shared/telling.ts';
import type { TellingRow } from '../db/common.ts';
import { forgetVoices } from '../db/spending.ts';
import { allowLikeness, rowOf } from '../db/tellings.ts';
import { removeIfGone } from '../delete.ts';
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

/** In seconds. Shorter clips refuse to sound like anyone, and longer ones are no better. */
const SAMPLE = { least: 5, most: 14 };
/** In seconds. What is said in one breath sounds better than single sentences, and stays close enough to the puppets. */
const BREATH = 6;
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
) => likeness > 0 && telling.audio.voice === 'own' && isReadable(telling, consent);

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

  await paid(
    { env, telling: row, pots: ['voices'] },
    {
      name: `voice-${lang}`,
      price: priceOfVoice(breaths.reduce((sum, { text }) => sum + text.length, 0)),
      saved: async () => (await env.MEDIA.head(folder(row.id) + file)) && true,
      run: async (ticket) => {
        const mp3 = await sayAll(ticket, breaths, await sampleOf(env, telling), telling.audio.secs);
        await writeOnce(env.MEDIA, row.id, file, mp3, 'audio/mpeg');
        return true;
      },
    },
  );
  // They may have taken it back in the meantime, or deleted the telling.
  if ((await rowOf(env.DB, row.id))?.likeness === 0) await dropVoices(env, row.id);
  await removeIfGone(env, row.id);
}

/** The beginning of what they told, without the quiet before it. */
async function sampleOf({ MEDIA }: Bindings, { id, words }: Telling): Promise<ArrayBuffer> {
  const voice = await readFile(MEDIA, id, 'voice.mp3');
  const sample = voice && cutMp3(new Uint8Array(voice), words[0]?.s ?? 0, SAMPLE.most);
  const isEnough = sample && (words.at(-1)?.e ?? 0) - (words[0]?.s ?? 0) >= SAMPLE.least;
  if (!isEnough) throw new Refused('failed', 'too short to sound like anyone');
  return sample;
}

type Breath = { text: string; at: number; until: number };

/** Whole sentences, together until they are long enough. Each ends where the next one starts. */
export function breathsOf({ words }: Pick<Subtitles, 'words'>, secs: number): Breath[] {
  const breaths: Word[][] = [];
  for (const { from, to } of splitSentences(words, Number.POSITIVE_INFINITY)) {
    const sentence = words.slice(from, to + 1);
    const last = breaths.at(-1);
    const isShort = last && (last.at(-1)?.e ?? 0) - (last[0]?.s ?? 0) < BREATH;
    if (last && isShort && textOf([...last, ...sentence]).length <= MOST_LETTERS) last.push(...sentence);
    else breaths.push(sentence);
  }
  return breaths.map((said, i) => ({
    text: textOf(said).slice(0, MOST_LETTERS),
    at: said[0]?.s ?? 0,
    until: breaths[i + 1]?.[0]?.s ?? secs,
  }));
}

async function sayAll(ticket: Ticket, breaths: Breath[], sample: ArrayBuffer, secs: number) {
  const clips: { at: number; mp3: ArrayBuffer }[] = [];
  const left = breaths.entries();
  const work = async () => {
    for (const [i, { text, at, until }] of left) {
      const most = Math.max(0.5, until - at - REST);
      // A sentence without a translation is said as it was.
      clips[i] = { at, mp3: await speakLike(ticket, sample, { text, language: languageOf(text), most }) };
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const mp3 = joinMp3s(clips, secs);
  if (!mp3) throw new Refused('failed', 'not an MP3');
  return mp3;
}

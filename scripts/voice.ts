// Says the lines of a storyteller with a Sarvam voice, and puts them together as the sound of one telling.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { z } from 'zod';
import { ANSWER_IN_ALL, TAIL, TALK_IN_ALL } from '../shared/limits.ts';
import { newMp3 } from '../web/audio/encoder.ts';
import { evenOut, levelsOf, newDigits } from '../web/audio/loudness.ts';
import { PIECE_STEP, planPieces } from '../web/audio/pieces.ts';
import { RATE, type Sound, secondsOf } from '../web/audio/sound.ts';
import { transcribe } from '../worker/paid/sarvam.ts';
import { asJson, send, type Ticket } from '../worker/paid/ticket.ts';
import { keyOf, resultsIn } from './looks.ts';
import { likeness, type Script, type Teller, withoutMarks } from './tellers.ts';
import type { SpokenLine } from './true-words.ts';

const FLASH = 'bulbul:v4-flash';
/** Another voice model of Sarvam's can be named in front of the command. Not in .env, which is uploaded. All but Flash act what the marks say. */
const MODEL = process.env.STORY_VOICE_MODEL || FLASH;

/** A line is said again when less than this of it was heard, three times at most. The best one stays. */
const GOOD = 0.9;
const TAKES = 3;
const PATIENCE = 90_000;
const PAUSE = 15_000;
/** Between two lines, and before the answer. In seconds. */
const BREATH = 0.35;
const TURN = 0.7;
/** Softer than this at the ends of a line is silence, in decibels. */
const SILENT = -50;
const FRAME = 0.02;

const ticket = (): Ticket => ({
  key: keyOf('SARVAM_API_KEY'),
  fetch,
  signal: AbortSignal.timeout(PATIENCE),
});

const Speech = z.object({
  audios: z.tuple([z.string().min(1)], z.unknown()),
  warnings: z.array(z.unknown()).nullish(),
});

/** Sarvam is busy now and then, so a line that failed is asked for again after a while. */
async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await ask();
    } catch (error) {
      if (i === 3 || /status 4(?!29)/.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, PAUSE));
    }
  }
}

async function say(line: string, { voice, lang }: Teller): Promise<Buffer> {
  const text = MODEL === FLASH ? withoutMarks(line) : line;
  const asked = ticket();
  const body = asJson(
    { 'api-subscription-key': asked.key },
    {
      text,
      language_code: lang,
      model: MODEL,
      speaker: voice,
      output_audio_codec: 'wav',
      speech_sample_rate: RATE,
    },
  );
  const { audios, warnings } = await send(asked, 'https://api.sarvam.ai/text-to-speech', body, Speech);
  if (warnings?.length) console.log(`  ${JSON.stringify(warnings)}`);
  return Buffer.from(audios[0], 'base64');
}

/** The samples of a WAV file with one channel of 16-bit sound. */
export function readWav(file: Buffer): Sound {
  let at = 12;
  let isRight = false;
  while (at + 8 <= file.length) {
    const [name, size] = [file.toString('latin1', at, at + 4), file.readUInt32LE(at + 4)];
    const from = at + 8;
    if (name === 'fmt ') {
      isRight =
        file.readUInt16LE(from + 2) === 1 &&
        file.readUInt32LE(from + 4) === RATE &&
        file.readUInt16LE(from + 14) === 16;
    }
    if (name === 'data') {
      if (!isRight) break;
      // A file that was streamed doesn't know its own length.
      const samples = Math.floor(Math.min(size, file.length - from) / 2);
      return Float32Array.from({ length: samples }, (_, i) => file.readInt16LE(from + i * 2) / 32_768);
    }
    at = from + size + (size % 2);
  }
  throw new Error('Not a WAV file of one channel, 16 bits and 48 kHz');
}

/** Without the silence at both ends. */
export function trimmed(sound: Sound): Sound {
  const levels = levelsOf(sound, FRAME);
  const first = levels.findIndex((level) => level > SILENT);
  const last = levels.findLastIndex((level) => level > SILENT);
  if (first < 0) throw new Error('Nothing was said');
  const [from, to] = [Math.max(0, first - 2), last + 4].map((frame) => frame * FRAME * RATE);
  return sound.slice(from, to);
}

const silence = (secs: number): Sound => new Float32Array(Math.round(secs * RATE));

function joined(sounds: Sound[]): Sound {
  const all: Sound = new Float32Array(sounds.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const sound of sounds) {
    all.set(sound, at);
    at += sound.length;
  }
  return all;
}

const encoders = async () => {
  const wasm = readFileSync(createRequire(import.meta.url).resolve('wasm-media-encoders/wasm/mp3'));
  return newMp3(await WebAssembly.compile(wasm));
};

/** What a phone would send of a telling: the pieces for speech to text, and the voice file. */
export type Recording = {
  pieces: { at: number; mp3: Blob }[];
  answer: { at: number; mp3: Blob };
  /** Everything that is said in it, the answer too. */
  lines: SpokenLine[];
  voice: Blob;
  secs: number;
  loud: string;
};

/** Says a whole telling. Every take stays in the folder, so nothing is said twice, and one can be deleted to say it again. */
export function newVoice(folder: string) {
  const { once, onceJson } = resultsIn(join(folder, 'takes'));

  /** The best of up to three takes of a line. */
  async function sayWell(name: string, line: string, teller: Teller, encode: (sound: Sound) => Blob) {
    let best: { sound: Sound; share: number } | undefined;
    for (let take = 1; take <= TAKES && (best?.share ?? 0) < GOOD; take++) {
      const file = await once(`${name}-${take}.wav`, () => patiently(() => say(line, teller)));
      const sound = trimmed(readWav(file));
      const heard = await onceJson(`${name}-${take}.json`, async () => {
        const mp3 = await encode(sound).arrayBuffer();
        const words = await patiently(() => transcribe(ticket(), mp3, 'codemix', []));
        return words.map(({ text }) => text).join(' ');
      });
      const share = likeness(withoutMarks(line), heard);
      if (!best || share > best.share) best = { sound, share };
      if (share < GOOD) console.log(`  ${name}-${take}: ${Math.round(share * 100)}% right. Heard: ${heard}`);
    }
    if (!best) throw new Error(`${name} was never said`);
    return best.sound;
  }

  return async function tell(teller: Teller, { story, part, lines, answer }: Script): Promise<Recording> {
    const name = `${teller.ai}-${story}-${part}`;
    const { piece, voice } = await encoders();
    const encode = (sound: Sound) => {
      const mp3 = piece();
      mp3.add(sound);
      return mp3.end();
    };
    const spoken: SpokenLine[] = [];
    /** `at` is where it starts in the recording. */
    const sayAll = async (said: string[], what: string, at: number) => {
      const sounds: Sound[] = [];
      for (const [i, line] of said.entries()) {
        if (i) sounds.push(silence(BREATH));
        const from = at + sounds.reduce((sum, sound) => sum + secondsOf(sound), 0);
        const sound = await sayWell(`${name}-${what}${i + 1}`, line, teller, encode);
        spoken.push({ text: withoutMarks(line), from, to: from + secondsOf(sound) });
        sounds.push(sound);
      }
      const sound = joined(sounds);
      evenOut(sound);
      return sound;
    };
    const telling = joined([await sayAll(lines, '', 0), silence(TURN)]);
    const answered = await sayAll(answer, 'answer', secondsOf(telling));
    const [told, replied] = [secondsOf(telling), secondsOf(answered)];
    if (told > TALK_IN_ALL || replied > ANSWER_IN_ALL) {
      throw new Error(
        `${name} is too long: ${told.toFixed(0)} s, and ${replied.toFixed(0)} s for the answer`,
      );
    }

    const pieces = planPieces(levelsOf(telling, PIECE_STEP), told).map(([from, to]) => ({
      at: from,
      mp3: encode(telling.subarray(Math.round(from * RATE), Math.round(to * RATE))),
    }));
    const whole = joined([telling, answered, silence(TAIL)]);
    const file = voice();
    file.add(whole);
    const digits = newDigits();
    digits.add(whole);
    return {
      pieces,
      answer: { at: told, mp3: encode(answered) },
      lines: spoken,
      voice: file.end(),
      secs: secondsOf(whole),
      loud: digits.read(),
    };
  };
}

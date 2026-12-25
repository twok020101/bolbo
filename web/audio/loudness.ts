import type { Cut } from '../../shared/cut.ts';
import type { Word } from '../../shared/telling.ts';
import { RATE, type Sound } from './sound.ts';

/** Loudness is in decibels under the loudest a file can hold: 0 is the top, speech is near -20. */
const SILENCE = -80;

const decibels = (meanSquare: number) => Math.max(SILENCE, 10 * Math.log10(meanSquare + 1e-12));

export function loudnessOf(samples: Float32Array): number {
  let sum = 0;
  for (const x of samples) sum += x * x;
  return decibels(sum / samples.length);
}

/** One loudness for every `secs` seconds. */
export function levelsOf(sound: Sound, secs: number): number[] {
  const step = Math.round(secs * RATE);
  return Array.from({ length: Math.floor(sound.length / step) }, (_, i) =>
    loudnessOf(sound.subarray(i * step, (i + 1) * step)),
  );
}

/** The value that a `share` of the numbers lie under. */
function percentile(numbers: number[], share: number): number {
  return numbers.toSorted((a, b) => a - b)[Math.floor((numbers.length - 1) * share)] ?? SILENCE;
}

/* While they talk */

/** How often the meter is asked, in seconds. */
export const LISTEN_EVERY = 0.05;

export type Heard = {
  talking: boolean;
  /** 0 to 1, for the kite. */
  level: number;
};

/** Tells talking from the room's own noise: louder than the quietest tenth of the last 10 s. */
export function newMeter() {
  const recent: number[] = [];
  let hold = 0;
  return (loudness: number): Heard => {
    recent.push(loudness);
    if (recent.length > 10 / LISTEN_EVERY) recent.shift();
    const room = Math.max(percentile(recent, 0.1), -64);
    if (loudness > room + 9)
      hold = 0.25 / LISTEN_EVERY; // the short gaps between words are talking too
    else if (hold > 0) hold--;
    return { talking: hold > 0, level: Math.min(1, Math.max(0, (loudness - room) / 35)) };
  };
}

/* Afterwards */

const FRAME = 0.02;
/** Shorter quiet than this is part of a word. */
const SHORTEST_PAUSE = 0.1;

/**
 * Where nobody is talking. Quiet is judged against the recording itself. With people or a TV in the background
 * there is no real quiet, so between two words anything clearly softer than the teller counts too.
 */
export function findPauses(sound: Sound, words: Word[]): Cut[] {
  const levels = levelsOf(sound, FRAME);
  const low = percentile(levels, 0.1);
  const quiet = low + 0.35 * (percentile(levels, 0.9) - low);
  const inWord = new Uint8Array(levels.length);
  for (const { s, e } of words) inWord.fill(1, Math.floor(s / FRAME), Math.ceil(e / FRAME));
  const voice = percentile(
    levels.filter((_, i) => inWord[i]),
    0.5,
  );

  const pauses: Cut[] = [];
  let from = 0;
  for (let i = 0; i <= levels.length; i++) {
    const level = levels[i] ?? 0;
    if (level < quiet || (words.length && !inWord[i] && level < voice - 6)) continue;
    if ((i - from) * FRAME >= SHORTEST_PAUSE) pauses.push([from * FRAME, i * FRAME]);
    from = i + 1;
  }
  return pauses;
}

/** The same loudness for every telling. Speech ends up near -19, and nothing goes over the top. */
export function evenOut(sound: Sound) {
  const TARGET = -19;
  const MOST = 20;
  const BEND = 0.6; // above this, peaks are pressed together
  const TOP = 0.84;

  const levels = levelsOf(sound, 0.4).filter((level) => level > -60);
  if (!levels.length) return;
  // Pauses don't count: only what is within 10 dB of the average.
  const talk = levels.filter((level) => level > average(levels) - 10);
  const gain = 10 ** (Math.min(MOST, TARGET - average(talk)) / 20);
  for (let i = 0; i < sound.length; i++) {
    const x = (sound[i] ?? 0) * gain;
    const size = Math.abs(x);
    sound[i] =
      size <= BEND ? x : Math.sign(x) * (BEND + (TOP - BEND) * Math.tanh((size - BEND) / (TOP - BEND)));
  }
}

const average = (levels: number[]) =>
  10 * Math.log10(levels.reduce((sum, level) => sum + 10 ** (level / 10), 0) / levels.length);

/** `Telling.audio.loud`: one digit, 0 to 9, for every 0.1 s, over sounds that follow each other. */
export function newDigits() {
  const step = RATE / 10;
  let digits = '';
  let sum = 0;
  let count = 0;
  return {
    add(sound: Sound) {
      for (const x of sound) {
        sum += x * x;
        if (++count < step) continue;
        digits += Math.min(9, Math.max(0, Math.round((decibels(sum / step) + 45) / 3.2)));
        sum = 0;
        count = 0;
      }
    },
    read: () => digits,
  };
}

import type { Cut } from '../../shared/cut.ts';
import type { Word } from '../../shared/telling.ts';
import { RATE, type Sound } from './sound.ts';

/** Loudness is in decibels under the middle a file can hold: 0 is the top, speech is near -20. */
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

export type Reading = {
  talking: boolean;
  /** 0 to 1, for the kite. */
  level: number;
};

/** A syllable gets softer as it ends, so the teller's loudness is taken over this long. In seconds. */
const SYLLABLE = 0.2;
/** Cars and horns outside are at least this much softer than the teller usually is, in decibels. */
const OUTSIDE = 10;

/**
 * Tells talking from the room's own noise: louder than the quietest tenth of the last 10 s. Tells it from the street
 * too: about as loud as the loud half of what was heard so far, which a single bang doesn't change.
 */
export function newMeter() {
  const recent: number[] = [];
  /** The last 20 s of loud sound, however long ago, so that a long pause doesn't make it forget the teller. */
  const loud: number[] = [];
  let hold = 0;
  return (loudness: number): Reading => {
    remember(recent, loudness, 10);
    const room = Math.max(percentile(recent, 0.1), -64);
    const isLoud = loudness > room + 9;
    const lately = average(recent.slice(-SYLLABLE / LISTEN_EVERY));
    if (isLoud) remember(loud, lately, 20);
    // The short gaps between words are talking too.
    if (isLoud && lately > percentile(loud, 0.5) - OUTSIDE) hold = 0.25 / LISTEN_EVERY;
    else if (hold > 0) hold--;
    return { talking: hold > 0, level: Math.min(1, Math.max(0, (loudness - room) / 35)) };
  };
}

function remember(readings: number[], reading: number, secs: number) {
  readings.push(reading);
  if (readings.length > secs / LISTEN_EVERY) readings.shift();
}

/* Afterwards */

const FRAME = 0.02;
/** Shorter quiet than this is part of a word. */
const SHORTEST_PAUSE = 0.1;
/** Other people's talk jumps up and down, so it is compared with the teller's over this long. */
const SMOOTH = 0.2;
/** Talking can get this much softer in one telling, and is still talking. */
const QUIETER = 15;
/** Background talk is at least this much softer than the teller. */
const SOFTER = 5;
/** With no word for longer than this, speech to text may have failed there, so its silence proves nothing. */
const LONGEST_GAP = 10;

/**
 * Where nobody is talking, judged against the loudness of the recording itself. With people or a TV in the
 * background nothing is really quiet, so between two words anything clearly softer than the teller counts too.
 * A word that speech to text missed is as loud as the others, and stays.
 */
export function findPauses(sound: Sound, words: Word[]): Cut[] {
  const levels = levelsOf(sound, FRAME);
  const [low, high] = [percentile(levels, 0.1), percentile(levels, 0.9)];
  const quiet = Math.min(low + 0.35 * (high - low), high - QUIETER);

  const around = Math.round(SMOOTH / FRAME / 2);
  const smooth = levels.map((_, i) => average(levels.slice(Math.max(0, i - around), i + around)));
  const spoken = words.flatMap(({ s, e }) => smooth.slice(Math.floor(s / FRAME), Math.ceil(e / FRAME)));
  const softer = percentile(spoken, 0.5) - SOFTER;
  const between = betweenWords(words, levels.length);

  const pauses: Cut[] = [];
  let from = 0;
  for (let i = 0; i <= levels.length; i++) {
    const isPause = (levels[i] ?? 0) < quiet || (between[i] && (smooth[i] ?? 0) < softer);
    if (isPause) continue;
    if ((i - from) * FRAME >= SHORTEST_PAUSE) pauses.push([from * FRAME, i * FRAME]);
    from = i + 1;
  }
  return pauses;
}

/** 1 for every frame that speech to text heard no word in. */
function betweenWords(words: Word[], frames: number): Uint8Array {
  const between = new Uint8Array(frames);
  if (!words.length) return between;
  const starts = [...words.map(({ s }) => s), frames * FRAME];
  const ends = [0, ...words.map(({ e }) => e)];
  for (const [i, to] of starts.entries()) {
    const from = ends[i] ?? 0;
    if (to - from <= LONGEST_GAP)
      between.fill(1, Math.ceil(from / FRAME), Math.max(0, Math.floor(to / FRAME)));
  }
  return between;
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
  const middle = average(levels);
  const talk = levels.filter((level) => level > middle - 10);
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

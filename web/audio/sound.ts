import type { Cut } from '../../shared/cut.ts';

/** Sound is one channel of samples, 48,000 a second, from -1 to 1. */
export type Sound = Float32Array<ArrayBuffer>;
export const RATE = 48_000;

export const secondsOf = (sound: Sound) => sound.length / RATE;

/** Any recording or MP3 to samples. Only the page can do this: browsers don't offer it to workers. */
export async function decode(file: Blob): Promise<Sound> {
  const decoded = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  // One copy, because a browser may refuse to hand an AudioBuffer's own memory to a worker.
  const sound: Sound = new Float32Array(decoded.length);
  decoded.copyFromChannel(sound, 0);
  return sound;
}

/** 10 ms, so that a cut doesn't click. */
const FADE = RATE / 100;

/** The sound that is left once the cuts are made. */
export function without(sound: Sound, cuts: Cut[]): Sound {
  const samplesAt = (secs: number) => Math.round(secs * RATE);
  const starts = [0, ...cuts.map(([, to]) => samplesAt(to))];
  const ends = [...cuts.map(([from]) => samplesAt(from)), sound.length];
  const kept = starts
    .map((start, i) => ({ start, end: ends[i] ?? sound.length }))
    .filter(({ start, end }) => end > start);

  const left: Sound = new Float32Array(kept.reduce((sum, { start, end }) => sum + end - start, 0));
  let at = 0;
  for (const { start, end } of kept) {
    const stretch = left.subarray(at, at + end - start);
    stretch.set(sound.subarray(start, end));
    if (start > 0) fade(stretch.subarray(0, FADE), false);
    if (end < sound.length) fade(stretch.subarray(-FADE), true);
    at += stretch.length;
  }
  return left;
}

function fade(samples: Float32Array, out: boolean) {
  for (let i = 0; i < samples.length; i++) {
    const share = i / samples.length;
    samples[i] = (samples[i] ?? 0) * (out ? 1 - share : share);
  }
}

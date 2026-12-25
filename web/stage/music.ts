/** Soft music under the voice. It carries on from one video of a story to the next, and has its own switch. */

import type { Mood } from '../../shared/telling.ts';
import { musicOf } from './files.ts';
import { seamless } from './loop.ts';

const KEY = 'bolbo:music';
/** How loud it is under a voice, and when there is only music. 0 to 1. */
const UNDER = 0.1;
const ALONE = 0.35;
/** The same tune, played as the telling feels: how fast, and how bright in Hz. */
const TUNE: Record<Mood, { speed: number; bright: number }> = {
  funny: { speed: 1.14, bright: 16_000 },
  exciting: { speed: 1.2, bright: 16_000 },
  plain: { speed: 1, bright: 16_000 },
  tender: { speed: 0.86, bright: 2400 },
  sad: { speed: 0.78, bright: 1500 },
  scary: { speed: 0.6, bright: 700 },
};
/** In seconds. */
const FADE = 0.3;
/** How long the end of the tune sounds together with its start, in seconds. */
const OVERLAP = 2;

/** Not an <audio>: an iPhone plays only one at a time, and ignores its volume. */
let context: AudioContext | undefined;
let volume: GainNode | undefined;
let tone: BiquadFilterNode | undefined;
let loop: { story: string; source?: AudioBufferSourceNode } | undefined;
/** The video that is playing now. */
let playing: { story: string; alone: boolean; mood: Mood } | undefined;
let resting = 0;

export const musicOn = (): boolean => localStorage.getItem(KEY) !== 'off';

/** Call inside a tap, or an iPhone keeps the music silent. */
export function wakeMusic(): void {
  if (!context) {
    context = new AudioContext();
    volume = context.createGain();
    volume.gain.value = 0;
    tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 16_000 });
    volume.connect(tone).connect(context.destination);
  }
  context.resume().then(
    // Once awake, it may wake again without a tap. Until there is a video, it must not disturb the microphone.
    () => !playing && hush(),
    () => {}, // Refused outside a tap. The next tap wakes it.
  );
}

async function load(story: string, url: string): Promise<void> {
  if (loop?.story === story || !context || !volume) return;
  loop?.source?.stop();
  const mine: typeof loop = { story };
  loop = mine;
  const file = await fetch(url);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  if (loop !== mine) return;
  mine.source = new AudioBufferSourceNode(context, { buffer: withoutSeam(buffer), loop: true });
  mine.source.connect(volume);
  mine.source.start();
  tune(playing?.mood);
}

function tune(mood: Mood = 'plain'): void {
  if (!context) return;
  const { speed, bright } = TUNE[mood];
  loop?.source?.playbackRate.setTargetAtTime(speed, context.currentTime, FADE / 3);
  tone?.frequency.setTargetAtTime(bright, context.currentTime, FADE / 3);
}

function withoutSeam(tune: AudioBuffer): AudioBuffer {
  const { numberOfChannels, sampleRate, length } = tune;
  const overlap = Math.min(OVERLAP * sampleRate, length / 2) | 0;
  const looped = new AudioBuffer({ numberOfChannels, sampleRate, length: length - overlap });
  for (let i = 0; i < numberOfChannels; i++) {
    looped.copyToChannel(seamless(tune.getChannelData(i), overlap), i);
  }
  return looped;
}

const fadeTo = (level: number) => {
  if (context) volume?.gain.setTargetAtTime(level, context.currentTime, FADE / 3);
};

export function startMusic(story: string, alone: boolean, mood: Mood = 'plain'): void {
  playing = { story, alone, mood };
  const url = musicOf(story);
  if (!url || !musicOn()) return;
  clearTimeout(resting);
  wakeMusic();
  fadeTo(alone ? ALONE : UNDER);
  tune(mood);
  load(story, url).catch(() => {
    // The video is whole without music. The next video of this story tries again.
    if (loop?.story === story) loop = undefined;
  });
}

function hush(): void {
  fadeTo(0);
  clearTimeout(resting);
  // Resting keeps the place in the tune.
  resting = window.setTimeout(() => void context?.suspend(), FADE * 1000);
}

export function stopMusic(): void {
  playing = undefined;
  hush();
}

/** Remembered on this phone. */
export function setMusic(on: boolean): void {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (!on) hush();
  else if (playing) startMusic(playing.story, playing.alone, playing.mood);
}

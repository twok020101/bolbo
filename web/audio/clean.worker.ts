import { type Cut, planCuts } from '../../shared/cut.ts';
import type { Ask, Joined, Piece, Reply, Voice } from './clean.ts';
import { evenOut, findPauses, levelsOf, newDigits } from './loudness.ts';
import { loadMp3, type Mp3 } from './mp3.ts';
import { loadNoiseRemover } from './noise.ts';
import { PIECE_STEP, planPieces } from './pieces.ts';
import { RATE, type Sound, secondsOf, without } from './sound.ts';

/** Turns the recordings of one telling into its voice file, away from the screen. clean.ts says what can be asked. */

async function load() {
  const [mp3, removeNoise] = await Promise.all([
    loadMp3(),
    loadNoiseRemover().catch(() => undefined), // the rest of the clean-up works without it
  ]);
  return { newPiece: mp3.piece, voice: mp3.voice(), removeNoise };
}
/** At once, so that a connection lost later can't stop the clean-up. One that was bad now gets another try later. */
let tools = load();
tools.catch(() => undefined);

/** Recordings that are not in the voice file yet. `at` is where each starts, as if one followed the other uncut. */
const waiting: { at: number; sound: Sound; noise: Joined['noise']; noiseMs: number }[] = [];
const digits = newDigits();
let recordedSecs = 0;
let voiceSecs = 0;

addEventListener('message', async ({ data: ask }: MessageEvent<Ask>) => {
  try {
    tools = tools.catch(load);
    const { newPiece, voice, removeNoise } = await tools;
    // From here on nothing waits, so one ask is finished before the next begins.
    if (ask.do === 'add') {
      const { sound } = ask;
      const at = recordedSecs;
      recordedSecs += secondsOf(sound);
      reply<Piece[]>(toPieces(sound, at, newPiece));
      const started = performance.now();
      const clean = removeNoise?.(sound);
      const noise = clean ? 'removed' : removeNoise ? 'too slow' : 'failed';
      waiting.push({ at, sound: clean ?? sound, noise, noiseMs: performance.now() - started });
    } else if (ask.do === 'join') {
      reply<Joined>(join(ask, voice));
    } else if (ask.do === 'silence') {
      const startsAt = voiceSecs;
      const silence = new Float32Array(Math.round(ask.secs * RATE));
      recordedSecs += secondsOf(silence);
      write(silence, voice);
      reply<number>(startsAt);
    } else {
      reply<Voice>({ mp3: voice.end(), secs: voiceSecs, loud: digits.read() });
    }
  } catch (error) {
    postMessage({ error: String(error) } satisfies Reply<never>);
  }
});

const reply = <T>(answer: T) => postMessage({ answer } satisfies Reply<T>);

/** For speech to text, which hears better before the noise is removed. */
function toPieces(sound: Sound, at: number, newMp3: () => Mp3): Piece[] {
  return planPieces(levelsOf(sound, PIECE_STEP), secondsOf(sound)).map(([from, to]) => {
    const mp3 = newMp3();
    mp3.add(sound.subarray(Math.round(from * RATE), Math.round(to * RATE)));
    return { at: at + from, mp3: mp3.end() };
  });
}

/** Cuts the oldest waiting recording, makes it as loud as every other, and adds it to the voice file. */
function join({ words, fillers }: Extract<Ask, { do: 'join' }>, voice: Mp3): Joined {
  const next = waiting.shift();
  if (!next) throw new Error('No recording to join');
  const { at, sound, noise, noiseMs } = next;
  const started = performance.now();
  const ownWords = words.map(({ w, s, e }) => ({ w, s: s - at, e: e - at }));
  const cuts = planCuts(findPauses(sound, ownWords), move(fillers, -at), ownWords, secondsOf(sound));
  const left = without(sound, cuts);
  evenOut(left);
  const cutDone = performance.now();
  const startsAt = voiceSecs;
  write(left, voice);
  return {
    cuts: move(cuts, at),
    startsAt,
    noise,
    noiseMs,
    cutMs: cutDone - started,
    mp3Ms: performance.now() - cutDone,
  };
}

const move = (cuts: Cut[], by: number): Cut[] => cuts.map(([from, to]) => [from + by, to + by]);

function write(sound: Sound, voice: Mp3) {
  voice.add(sound);
  digits.add(sound);
  voiceSecs += secondsOf(sound);
}

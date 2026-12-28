import { keepScreenOn } from '../awake.ts';
import { LISTEN_EVERY, loudnessOf, newMeter } from './loudness.ts';
import { decode, type Sound, secondsOf } from './sound.ts';

declare global {
  interface Navigator {
    /** Safari only. Without it an iPhone keeps playing through the quiet call speaker after recording. */
    audioSession?: { type: 'auto' | 'playback' | 'play-and-record' };
  }
}

export type MicProblem =
  | 'refused' // the person said no, and the phone will ask them again
  | 'blocked' // off in the settings of the phone or the browser
  | 'missing' // no microphone, or this browser can't record
  | 'busy' // a call or another app has it
  | 'unreadable'; // recorded, but this phone can't open its own recording

export class MicError extends Error {
  constructor(
    readonly why: MicProblem,
    cause: unknown,
  ) {
    super(why, { cause });
  }
}

export type Take = {
  /** Sending the take moves this away. `file` still has it, for another try. */
  sound: Sound;
  /** Over a second at the end is missing, which some iPhones do. Offer to tell it again. */
  lostEnd: boolean;
  /** Seconds recorded, by the clock. */
  secs: number;
  /** As the phone made it. */
  file: Blob;
  decodeMs: number;
};

/** 'interrupted' is a phone call, another app or a locked screen. */
export type Ending = 'limit' | 'interrupted';

export type Recorder = {
  /** 0 to 1, for the kite. */
  level(): number;
  talking(): boolean;
  /** Seconds of talking so far. */
  readonly said: number;
  /** Seconds so far, pauses included. */
  readonly total: number;
  /** When it ended by itself. What was said is kept: call `stop` for it. Nothing happens if they end it first. */
  readonly ended: Promise<Ending>;
  /** Closes the microphone at once, so that sound may be started in the same tap. */
  stop(): Promise<Take>;
  cancel(): void;
};

/** In seconds. */
type Limits = { talk: number; inAll: number };

/** At the limit they may still finish their sentence: it ends at their next breath, or after this long. In seconds. */
const LAST_WORDS = 4;

/** The time in all is never longer, because the server refuses more. */
export const isOver = (said: number, total: number, talking: boolean, { talk, inAll }: Limits) =>
  total >= inAll || said >= talk + LAST_WORDS || (said >= talk && !talking);

/** Opens the microphone. Call it inside a tap. Stops by itself after `talk` seconds of talking or `inAll` seconds. */
export async function record(limits: Limits): Promise<Recorder> {
  let context: AudioContext | undefined;
  let stream: MediaStream | undefined;
  try {
    useSpeaker(false);
    // Before anything waits: outside the tap an iPhone would leave it silent.
    context = new AudioContext();
    stream = await openMicrophone();
    return start(stream, context, limits);
  } catch (error) {
    release(stream, context);
    throw error instanceof MicError ? error : new MicError('missing', error);
  }
}

/** Closes the microphone, and gives the phone's loud speaker back. */
export function release(stream?: MediaStream, context?: AudioContext) {
  for (const track of stream?.getTracks() ?? []) track.stop();
  context?.close();
  useSpeaker(true);
}

function start(stream: MediaStream, context: AudioContext, limits: Limits): Recorder {
  const loudnessNow = listenTo(stream, context);
  const file = new MediaRecorder(stream, { mimeType: bestFormat(), audioBitsPerSecond: 64_000 });
  const chunks: Blob[] = [];
  file.addEventListener('dataavailable', ({ data }) => chunks.push(data));
  const written = new Promise((resolve) => file.addEventListener('stop', resolve));
  // A piece every second, so that a recording that ends badly is still there.
  file.start(1000);

  let tellEnded: (why: Ending) => void;
  const ended = new Promise<Ending>((resolve) => {
    tellEnded = resolve;
  });
  const interrupted = () => end('interrupted');
  const hidden = () => document.hidden && interrupted();

  const hear = newMeter();
  let heard = hear(loudnessNow());
  let said = 0;
  const started = performance.now();
  let total = 0;
  const timer = setInterval(() => {
    const now = (performance.now() - started) / 1000;
    heard = hear(loudnessNow());
    if (heard.talking) said += now - total;
    total = now;
    if (isOver(said, total, heard.talking, limits)) end('limit');
  }, LISTEN_EVERY * 1000);

  // The microphone may never come back, so end here and keep what there is.
  const [track] = stream.getAudioTracks();
  track?.addEventListener('mute', interrupted);
  track?.addEventListener('ended', interrupted);
  document.addEventListener('visibilitychange', hidden);
  const screen = keepScreenOn();

  let open = true;
  function close() {
    if (!open) return;
    open = false;
    total = (performance.now() - started) / 1000;
    heard = { talking: false, level: 0 };
    clearInterval(timer);
    document.removeEventListener('visibilitychange', hidden);
    if (file.state !== 'inactive') file.stop();
    release(stream, context);
    screen.then((lock) => lock?.release());
  }
  function end(why: Ending) {
    if (!open) return;
    close();
    tellEnded(why);
  }

  return {
    level: () => heard.level,
    talking: () => heard.talking,
    get said() {
      return said;
    },
    get total() {
      return total;
    },
    ended,
    async stop() {
      close();
      // After a phone call some iPhones never say that the recording is written.
      await Promise.race([written, new Promise((resolve) => setTimeout(resolve, 2000))]);
      return toTake(new Blob(chunks, { type: file.mimeType }), total);
    },
    cancel: close,
  };
}

async function toTake(file: Blob, secs: number): Promise<Take> {
  const started = performance.now();
  const sound = await decode(file).catch((error) => {
    throw new MicError('unreadable', error);
  });
  return {
    sound,
    secs,
    lostEnd: secs - secondsOf(sound) > 1,
    file,
    decodeMs: performance.now() - started,
  };
}

/** Call `useSpeaker` before, and `release` afterwards. */
export async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices || !('MediaRecorder' in globalThis)) throw new MicError('missing', undefined);
  try {
    // The phone's own clean-up leaves more noise than ours, and speech to text hears better without either.
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError')
      throw new MicError((await asksAgain()) ? 'refused' : 'blocked', error);
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new MicError('missing', error);
    throw new MicError('busy', error);
  }
}

/** Safari asks again after a no. Chrome only does so when its question was closed without an answer. */
async function asksAgain(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' })).state === 'prompt';
  } catch {
    return false; // This browser can't tell.
  }
}

const bestFormat = () =>
  ['audio/webm;codecs=opus', 'audio/mp4'].find((format) => MediaRecorder.isTypeSupported(format));

/** Off before a microphone opens. `release` turns it on again. */
export function useSpeaker(on: boolean) {
  if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'play-and-record';
}

/** The loudness right now, without the rumble of a hand or a fan. */
function listenTo(stream: MediaStream, context: AudioContext): () => number {
  const rumble = [0, 1].map(() => new BiquadFilterNode(context, { type: 'highpass', frequency: 150 }));
  const analyser = new AnalyserNode(context, { fftSize: 2048 });
  let node: AudioNode = new MediaStreamAudioSourceNode(context, { mediaStream: stream });
  for (const next of [...rumble, analyser]) node = node.connect(next);
  const samples = new Float32Array(analyser.fftSize);
  return () => {
    analyser.getFloatTimeDomainData(samples);
    return loudnessOf(samples);
  };
}

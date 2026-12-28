import { type HeardSoFar, LINE_REFUSED, type Refusal } from '../../shared/api.ts';
import { ApiError } from '../api.ts';
import { keepScreenOn } from '../awake.ts';
import { loudnessOf } from './loudness.ts';
import { MicError, openMicrophone, release, useSpeaker } from './recorder.ts';
import address from './samples.worklet.ts?worker&url';

/** The microphone stays open while someone reads aloud, and Saaras writes down what it hears. Nothing is recorded. */

export type Line = {
  /** 0 to 1, to show that they are heard. */
  level: () => number;
  /** While it is deaf, Saaras hears silence: the app itself says something. */
  setDeaf: (isDeaf: boolean) => void;
  close: () => void;
};

type Listener = {
  /** The first one is empty: from then on somebody listens. */
  heard: (heard: HeardSoFar) => void;
  /** It ended by itself. An error is an ApiError or a MicError, and none means that there was nothing wrong. */
  ended: (error?: unknown) => void;
};

/** From here to there is the loudness of someone who talks, in decibels. */
const [QUIET, LOUD] = [-50, -20];

/** Call inside a tap. `connect` opens the socket, and is tried again when it rejects. */
export async function openLine(
  connect: (use: (socket: WebSocket) => Promise<void>) => Promise<void>,
  on: Listener,
): Promise<Line> {
  useSpeaker(false);
  // Before anything waits: outside the tap an iPhone would leave it silent.
  const context = new AudioContext();
  let stream: MediaStream | undefined;
  try {
    stream = await openMicrophone();
    await context.audioWorklet.addModule(address);
  } catch (error) {
    release(stream, context);
    throw error instanceof MicError ? error : new MicError('missing', error);
  }
  const samples = new AudioWorkletNode(context, 'samples', { numberOfOutputs: 0 });
  const rumble = new BiquadFilterNode(context, { type: 'highpass', frequency: 100 });
  new MediaStreamAudioSourceNode(context, { mediaStream: stream }).connect(rumble).connect(samples);

  let socket: WebSocket | undefined;
  let isOpen = true;
  let isDeaf = false;
  let level = 0;
  /** What they said before anybody listened. */
  let early: ArrayBuffer[] = [];
  samples.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    if (isDeaf) new Int16Array(data).fill(0);
    const loudness = loudnessOf(Float32Array.from(new Int16Array(data), (sample) => sample / 32768));
    level = Math.max(0, Math.min(1, (loudness - QUIET) / (LOUD - QUIET)));
    if (socket) socket.send(data);
    else early.push(data);
  };

  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    socket?.close();
    document.removeEventListener('visibilitychange', hidden);
    release(stream, context);
    screen.then((lock) => lock?.release());
  };
  const end = (error?: unknown) => {
    if (!isOpen) return;
    close();
    on.ended(error);
  };
  // The microphone may never come back.
  const hidden = () => document.hidden && end();
  document.addEventListener('visibilitychange', hidden);
  const [track] = stream.getAudioTracks();
  track?.addEventListener('mute', () => end());
  track?.addEventListener('ended', () => end());
  const screen = keepScreenOn();

  connect(
    (opening) =>
      new Promise((resolve, reject) => {
        if (!isOpen) return opening.close();
        opening.addEventListener('message', ({ data }) => {
          if (!isOpen) return opening.close();
          if (!socket) {
            socket = opening;
            for (const sound of early) socket.send(sound);
            early = [];
            resolve();
          }
          on.heard(JSON.parse(data));
        });
        opening.addEventListener('close', ({ code, reason }) => {
          const error = code === LINE_REFUSED ? new ApiError(reason as Refusal) : undefined;
          if (!socket) return reject(error ?? new ApiError(navigator.onLine ? 'failed' : 'offline'));
          end(error ?? (code === 1000 ? undefined : new ApiError(navigator.onLine ? 'failed' : 'offline')));
        });
      }),
  ).catch(end);

  return {
    level: () => level,
    setDeaf(next) {
      isDeaf = next;
    },
    close,
  };
}

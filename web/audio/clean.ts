import type { Cut } from '../../shared/cut.ts';
import type { Word } from '../../shared/telling.ts';
import type { Sound } from './sound.ts';

/** What clean.worker.ts can be asked. It answers in the same order. */
export type Ask =
  | { do: 'add'; sound: Sound }
  | { do: 'join'; words: Word[]; fillers: Cut[] }
  | { do: 'silence'; secs: number }
  | { do: 'finish' };
export type Reply<T> = { answer: T } | { error: string };

/** A stretch of the recording for speech to text. `at` is where it starts, in seconds. */
export type Piece = { at: number; mp3: Blob };

export type Joined = {
  /** What was taken out, in the times of the whole recording. */
  cuts: Cut[];
  /** Where this recording starts in the voice file. */
  startsAt: number;
  noise: 'removed' | 'too slow' | 'failed';
  noiseMs: number;
  cutMs: number;
  mp3Ms: number;
};

export type Voice = { mp3: Blob; secs: number; loud: string };

/** Makes the voice file of one telling. Close it afterwards: that is what frees the memory. */
export type Cleaner = {
  /** Takes the sound away and returns it in pieces under 28 s. Its noise is then removed in the background. */
  add(sound: Sound): Promise<Piece[]>;
  /** Cuts the oldest sound not joined yet, and puts it at the end of the voice file. */
  join(words: Word[], fillers: Cut[]): Promise<Joined>;
  /** Adds silence, as if they had recorded it. Returns where it starts in the voice file. */
  silence(secs: number): Promise<number>;
  finish(): Promise<Voice>;
  close(): void;
};

type Started = { worker: Worker; broken: Promise<never> };
let spare: Started | undefined;

function start(): Started {
  const worker = new Worker(new URL('./clean.worker.ts', import.meta.url), { type: 'module' });
  const broken = new Promise<never>((_, reject) => {
    worker.addEventListener('error', (event) => {
      if (spare?.worker === worker) spare = undefined;
      reject(new Error(event.message || 'The clean-up did not load'));
    });
  });
  broken.catch(() => undefined); // whoever asks it something gets this error
  return { worker, broken };
}

/** Call when a screen for telling opens. Then a connection lost at the end can't stop the clean-up from loading. */
export function prepareCleaner() {
  spare ??= start();
}

/** Call when that screen is left. A clean-up that nobody used would keep over 30 MB. */
export function dropCleaner() {
  spare?.worker.terminate();
  spare = undefined;
}

export function openCleaner(): Cleaner {
  const { worker, broken } = spare ?? start();
  spare = undefined;

  let last: Promise<unknown> = Promise.resolve();
  function ask<T>(question: Ask, move: Transferable[] = []): Promise<T> {
    const answered = last.then(
      () =>
        new Promise<T>((resolve, reject) => {
          broken.catch(reject);
          worker.onmessage = ({ data }: MessageEvent<Reply<T>>) => {
            if ('answer' in data) resolve(data.answer);
            else reject(new Error(data.error));
          };
          worker.postMessage(question, move);
        }),
    );
    last = answered.catch(() => undefined); // the caller has the error, and the next ask can still work
    return answered;
  }

  return {
    add: (sound) => ask<Piece[]>({ do: 'add', sound }, [sound.buffer]),
    join: (words, fillers) => ask<Joined>({ do: 'join', words, fillers }),
    silence: (secs) => ask<number>({ do: 'silence', secs }),
    finish: () => ask<Voice>({ do: 'finish' }),
    close: () => worker.terminate(),
  };
}

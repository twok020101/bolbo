/** The clock of a video. The voice's <audio> is the only clock; without a voice, the page's own time stands in. */

import type { Film } from '../../shared/telling.ts';
import { silence } from './silence.ts';

/** Where we are: which telling of the film, and how many seconds into it. */
export type Moment = { clip: number; t: number };

type Listener = {
  /** Every frame while playing. `dt` is the seconds since the last one. */
  frame(moment: Moment, dt: number): void;
  jump(moment: Moment): void;
  end(): void;
  /**
   * The voice isn't playing, and only a tap can start it: the phone refused the sound, or something else stopped it,
   * such as a call, headphones that came out, or the phone's own controls. Pause until there is one.
   */
  blocked(): void;
};

export type Clock = {
  play(): void;
  pause(): void;
  /** Seconds from the start of the film. */
  seek(seconds: number): void;
  destroy(): void;
  readonly t: number;
  readonly playing: boolean;
  readonly ended: boolean;
};

let shared: HTMLAudioElement | undefined;
let allowed = false;
/** Many videos share one <audio>. Only the one that plays has it. */
let holder: Clock | undefined;

/** The one <audio> of the app: a phone that let it play once lets it play again. */
export function sharedAudio(): HTMLAudioElement {
  if (!shared) {
    shared = new Audio();
    shared.preload = 'auto';
  }
  return shared;
}

const sound = (audio: HTMLAudioElement): Promise<void> =>
  audio.play().then(() => {
    allowed = true;
  });

/** Call inside a tap: after this the phone lets the voice start by itself. */
export function unlock(): void {
  if (allowed || holder?.playing) return;
  holder = undefined;
  const audio = sharedAudio();
  const url = URL.createObjectURL(silence(0.1));
  audio.src = url;
  sound(audio)
    // Refused, or a voice took over at once. The next tap tries again.
    .catch(() => {})
    .finally(() => URL.revokeObjectURL(url));
}

export function clockOf(film: Film, audio: HTMLAudioElement, on: Listener): Clock {
  let clip = 0;
  let t = 0;
  let playing = false;
  let ended = false;
  let frame = 0;
  let last = 0;
  /** The telling whose voice is in the <audio>, while this clock has it. */
  let loaded = -1;
  /** Tellings whose file would not play. */
  const broken = new Set<number>();

  const lengths = film.map((telling) => telling.audio.secs);
  const before = (n: number) => lengths.slice(0, n).reduce((sum, secs) => sum + secs, 0);
  /** Without a voice, the captions carry on alone. */
  const voiced = () => {
    const audio = film[clip]?.audio;
    return !!audio?.url && audio.voice !== 'none' && !broken.has(clip);
  };

  /** Puts the voice where the picture is. */
  const place = () => {
    if (holder === clock && Math.abs(audio.currentTime - t) > 0.05) audio.currentTime = t;
  };

  const speak = () => {
    if (holder !== clock || loaded !== clip) {
      holder = clock;
      loaded = clip;
      audio.src = film[clip]?.audio.url ?? '';
      // An iPhone forgets a place that was set before it knew how long the file is.
      audio.addEventListener('loadedmetadata', place, { once: true });
    }
    place();
    // A refusal, a pause that came first, or a broken file. `tick` sees which.
    sound(audio).catch(() => {});
  };

  const start = () => {
    if (holder !== clock) holder?.pause();
    if (voiced()) speak();
    else if (holder === clock) audio.pause();
  };

  const over = () => (voiced() ? audio.ended : t >= (lengths[clip] ?? 0));

  const tick = (at: number) => {
    const gone = Math.min(0.1, (at - last) / 1000);
    last = at;
    const was = t;
    if (loaded === clip && audio.error) broken.add(clip);
    if (voiced() && audio.paused && !audio.ended) return on.blocked();
    if (!voiced()) t += gone;
    // Until the file is there, and while it jumps, its time means nothing.
    else if (audio.readyState > 1 && !audio.seeking) t = Math.max(t, audio.currentTime);
    on.frame({ clip, t }, t - was);
    if (over()) {
      if (clip < film.length - 1) {
        clip++;
        t = 0;
        start();
      } else {
        clock.pause();
        ended = true;
        on.end();
        return;
      }
    }
    if (playing) frame = requestAnimationFrame(tick);
  };

  const clock: Clock = {
    play() {
      if (playing) return;
      if (ended) clock.seek(0);
      playing = true;
      last = performance.now();
      start();
      frame = requestAnimationFrame(tick);
    },
    pause() {
      playing = false;
      cancelAnimationFrame(frame);
      if (holder === clock) audio.pause();
    },
    seek(seconds) {
      const at = Math.max(0, seconds);
      clip = lengths.findLastIndex((_, i) => before(i) <= at);
      t = Math.min(at - before(clip), lengths[clip] ?? 0);
      ended = false;
      if (playing) start();
      else place();
      on.jump({ clip, t });
    },
    destroy() {
      clock.pause();
      if (holder !== clock) return;
      holder = undefined;
      audio.removeAttribute('src');
    },
    get t() {
      return before(clip) + t;
    },
    get playing() {
      return playing;
    },
    get ended() {
      return ended;
    },
  };
  return clock;
}

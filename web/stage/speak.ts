/** One puppet says one thing, outside any video, and leans with its voice. */

import { sharedAudio } from './player.ts';
import { swayOf } from './sway.ts';

export type Speech = {
  /** False when the phone wanted a tap first, or can't play it. The words are on the screen anyway. */
  done: Promise<boolean>;
  stop(): void;
};

/** `loud` is one digit for every 0.1 s, as in a telling. */
export function speak(puppet: HTMLElement | undefined, url: string, loud: string): Speech {
  const audio = sharedAudio();
  const sway = swayOf({ words: [], audio: { loud } });
  sway.move(puppet?.querySelector<HTMLElement>('.body') ?? undefined);
  let frame = 0;
  let last = performance.now();
  const step = (now: number) => {
    sway.step(audio.currentTime, Math.min(0.1, (now - last) / 1000), 1);
    last = now;
    frame = requestAnimationFrame(step);
  };

  const over = new AbortController();
  const done = new Promise<boolean>((resolve) => {
    const end = (heard: boolean) => {
      over.abort();
      cancelAnimationFrame(frame);
      // Upright again.
      sway.move(undefined);
      resolve(heard);
    };
    const { signal } = over;
    signal.addEventListener('abort', () => resolve(false));
    audio.addEventListener('ended', () => end(true), { signal });
    audio.addEventListener('error', () => end(false), { signal });
    audio.src = url;
    audio.play().then(
      () => {
        if (!signal.aborted) frame = requestAnimationFrame(step);
      },
      () => end(false),
    );
  });
  return {
    done,
    stop() {
      if (over.signal.aborted) return;
      over.abort();
      cancelAnimationFrame(frame);
      audio.pause();
      sway.move(undefined);
    },
  };
}

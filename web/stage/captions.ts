/** The words on the plate, with the one being spoken in yellow. */

import type { Word } from '../../shared/telling.ts';
import { make } from './actor.ts';
import { move } from './motion.ts';
import type { Caption } from './timeline.ts';

export type Captions = {
  /** Shows what is being said at `t`, `dt` seconds after the last time. Returns the number of the caption, -1 for none. */
  at(t: number, dt: number): number;
  /** Forgets what is on the plate, because someone else may have written on it. */
  reset(): void;
};

/** Before the first word, and before anything was shown at all. */
const NONE = -1;
const NEVER = -2;

export function captions(plate: HTMLElement, words: Word[], all: Caption[]): Captions {
  let spoken = NEVER;
  let shown = NEVER;
  let spans: HTMLElement[] = [];

  const write = (caption: Caption | undefined) => {
    plate.toggleAttribute('data-quiet', !caption);
    if (!caption) return;
    spans = words.slice(caption.from, caption.to + 1).map(({ w }) => make('b', '', w));
    plate.replaceChildren(...spans.flatMap((span) => [span, ' ']));
    plate.dataset.size = caption.size;
  };

  return {
    at(t, dt) {
      let now = Math.max(NONE, spoken);
      if ((words[now]?.s ?? 0) > t) now = NONE;
      while ((words[now + 1]?.s ?? Number.POSITIVE_INFINITY) <= t) now++;
      if (now === spoken) return shown;

      // Words that open a video alone are up before the voice, so the stage is never empty.
      const opens = now === NONE && all[0]?.size === 'alone';
      const next = opens ? 0 : all.findIndex(({ from, to }) => now >= from && now <= to);
      if (next !== shown) {
        write(all[next]);
        for (const animation of plate.getAnimations()) animation.cancel();
        if (dt && all[next]?.size === 'alone') move(plate, 'press');
      } else spans[spoken - (all[next]?.from ?? 0)]?.classList.remove('now');
      spans[now - (all[next]?.from ?? 0)]?.classList.add('now');
      spoken = now;
      shown = next;
      return shown;
    },
    reset() {
      spoken = shown = NEVER;
    },
  };
}

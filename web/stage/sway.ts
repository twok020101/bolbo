/** Leans one thing with the voice: more when it is louder, still when it is quiet. */

import type { Telling } from '../../shared/telling.ts';
import { still } from './motion.ts';
import { level } from './timeline.ts';

/** The furthest it leans, in degrees. */
const FURTHEST = 3.2;
/** How fast it follows a voice that gets louder, and one that gets quieter. */
const RISE = 18;
const FALL = 7;

export type Sway = {
  /** Who leans from now on. */
  move(target: HTMLElement | undefined): void;
  /** `side` is 1 or -1. */
  step(t: number, dt: number, side: number): void;
};

type Voice = Pick<Telling, 'words'> & { audio: Pick<Telling['audio'], 'loud'> };

export function swayOf({ words, audio }: Voice): Sway {
  const calm = still();
  let who: HTMLElement | undefined;
  let lean = 0;
  const put = () => {
    if (who) who.style.rotate = lean ? `${lean.toFixed(2)}deg` : '';
  };
  /** 0 to 1. When nobody measured the voice, a gentle wave through each word. */
  const loudness = (t: number): number => {
    if (audio.loud) return level(audio.loud, t);
    const word = words.findLast(({ s }) => s <= t);
    return word?.w && t < word.e ? 0.55 + 0.45 * Math.sin((t - word.s) * 17) : 0;
  };
  return {
    move(target) {
      if (target === who) return;
      lean = 0;
      put();
      who = target;
    },
    step(t, dt, side) {
      if (calm || !dt) return;
      const goal = loudness(t) * FURTHEST * side;
      const next = lean + (goal - lean) * Math.min(1, dt * (Math.abs(goal) > Math.abs(lean) ? RISE : FALL));
      if (Math.abs(next - lean) < 0.01) return;
      lean = next;
      put();
    },
  };
}

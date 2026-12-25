/** The same speeds and curves as tokens.css, for movements that are started from code. */

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/** True when the person asked their phone for less movement. */
export const still = () => reduced.matches;

export const ease = {
  /** Arriving: fast, then soft. */
  flick: 'cubic-bezier(.2,.9,.25,1)',
  /** Hanging or walking. */
  swing: 'cubic-bezier(.45,0,.55,1)',
  /** Going away: slow, then gone. */
  leave: 'cubic-bezier(.6,0,.9,.4)',
} as const;

/** In milliseconds. */
export const time = { tap: 120, swap: 240, enter: 420, settle: 640, show: 900 } as const;

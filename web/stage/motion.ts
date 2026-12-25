/** The same speeds and curves as tokens.css, and the moves every puppet is made of. Only transform and opacity change. */

import type { Move } from '../../shared/story.ts';

/** True when the person asked their phone for less movement. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/** An arrival or a fade, when the person asked for less movement. */
const FADE = 150;

const { flick, swing, leave } = ease;
const HOME = 'none';

/** The pose the last move ended in, whatever it was. */
const from = (easing: string): Keyframe => ({ transform: HOME, composite: 'add', easing });

/** Steps on a rod, from the edge of the cloth to its place. The body leans the way it walks. */
const WALK = [
  [1, 5, 0],
  [0.48, -2, 0.3],
  [0.12, 5, 0.6],
  [0, 4, 0.8],
  [0, 0, 1],
] as const;

/** Just past the cloth's edge, on the left or the right. `--x` is how far the puppet stands from the left. */
const OUTSIDE = { left: '(var(--x) + 100% + 24px) * -1', right: '(100cqw - var(--x) + 24px)' } as const;
type Side = keyof typeof OUTSIDE;

const step = (side: Side, far: number, lean: number): string =>
  `translateX(calc(${OUTSIDE[side]} * ${far})) rotate(${side === 'left' ? lean : -lean}deg)`;

const walkIn = (side: Side): Keyframe[] =>
  WALK.map(([far, lean, offset]) => ({ transform: step(side, far, lean), offset, easing: swing }));

const walkOut = (side: Side): Keyframe[] =>
  WALK.map(([far, lean, offset]) => ({
    transform: step(side, far, -lean),
    composite: 'add' as const,
    offset: 1 - offset,
    easing: swing,
  })).reverse();

type Kind =
  /** Arrives, from nothing. */
  | 'in'
  /** Goes, and is off the stage afterwards. */
  | 'out'
  /** Ends in another place. */
  | 'place'
  /** Bends where it stands, so it never undoes the place. */
  | 'body';

type Steps = {
  kind: Kind;
  ms: number;
  frames: Keyframe[];
  /** It goes somewhere, and a second time would start over. */
  once?: boolean;
};

export const moves: Record<Move, Steps> = {
  left: { kind: 'in', ms: time.show, frames: walkIn('left') },
  right: { kind: 'in', ms: time.show, frames: walkIn('right') },
  drop: {
    kind: 'in',
    ms: time.settle,
    frames: [
      { transform: 'translateY(-90cqh) rotate(-3deg)', easing: 'cubic-bezier(.35,0,.9,.6)' },
      { transform: 'translateY(0) scaleY(.93)', offset: 0.56, easing: flick },
      { transform: 'translateY(-2cqh) rotate(1.5deg)', offset: 0.74, easing: leave },
      { transform: HOME },
    ],
  },
  press: {
    kind: 'in',
    ms: time.enter,
    frames: [
      { transform: 'scale(1.7)', opacity: 0, easing: flick },
      { transform: 'scale(.94)', opacity: 1, offset: 0.6, easing: swing },
      { transform: HOME, opacity: 1 },
    ],
  },
  hang: {
    kind: 'in',
    ms: 800,
    frames: [
      { transform: 'translateY(-90cqh) rotate(-8deg)', easing: flick },
      { transform: 'translateY(0) rotate(7deg)', offset: 0.5, easing: swing },
      { transform: 'rotate(-3deg)', offset: 0.76, easing: swing },
      { transform: HOME },
    ],
  },
  /** Comes down on the wind, as a cut kite does. */
  drift: {
    kind: 'in',
    ms: 1200,
    frames: [
      { transform: 'translate(-60cqw,-50cqh) rotate(-24deg)', easing: swing },
      { transform: 'translate(-22cqw,-12cqh) rotate(14deg)', offset: 0.4, easing: swing },
      { transform: 'translate(4cqw,-6cqh) rotate(-9deg)', offset: 0.75, easing: swing },
      { transform: HOME },
    ],
  },
  lift: {
    kind: 'out',
    ms: time.swap,
    frames: [
      { ...from(leave), offset: 0 },
      { opacity: 1, offset: 0, easing: leave },
      { transform: 'scale(1.35)', composite: 'add', offset: 1 },
      { opacity: 0, offset: 1 },
    ],
  },
  'off-left': { kind: 'out', ms: 800, frames: walkOut('left') },
  'off-right': { kind: 'out', ms: 800, frames: walkOut('right') },
  kick: {
    kind: 'place',
    ms: time.show,
    frames: [
      from(flick),
      { transform: 'translate(14cqw,-22cqh) rotate(200deg)', offset: 0.45, easing: leave },
      { transform: 'translate(20cqw,0) rotate(330deg)', offset: 0.85 },
      { transform: 'translate(22cqw,0) rotate(360deg)' },
    ],
  },
  creep: {
    kind: 'place',
    once: true,
    ms: 1100,
    frames: [
      from('linear'),
      { transform: 'translateX(5cqw) rotate(3deg)', offset: 0.25 },
      { transform: 'translateX(9cqw) rotate(-2deg)', offset: 0.5 },
      { transform: 'translateX(14cqw) rotate(3deg)', offset: 0.75 },
      { transform: 'translateX(18cqw)' },
    ],
  },
  flutter: {
    kind: 'place',
    ms: 1200,
    frames: [
      from('linear'),
      { transform: 'translate(4cqw,-5cqh) rotate(9deg)', offset: 0.3 },
      { transform: 'translate(-2cqw,-8cqh) rotate(-7deg)', offset: 0.65 },
      { transform: 'translate(2cqw,-6cqh) rotate(3deg)' },
    ],
  },
  hop: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(flick),
      { transform: 'translateY(-9cqh) rotate(5deg)', offset: 0.38, easing: swing },
      { transform: 'translateY(0) rotate(-3deg)', offset: 0.74, easing: swing },
      { transform: HOME },
    ],
  },
  /** Right up, for the string of a kite. */
  jump: {
    kind: 'body',
    ms: time.show,
    frames: [
      from(swing),
      { transform: 'scaleY(.93)', offset: 0.2, easing: flick },
      { transform: 'translateY(-14cqh) rotate(4deg)', offset: 0.5, easing: leave },
      { transform: 'translateY(0) scaleY(.95)', offset: 0.8, easing: swing },
      { transform: HOME },
    ],
  },
  wag: {
    kind: 'body',
    ms: 760,
    frames: [
      from('linear'),
      { transform: 'rotate(7deg)', offset: 0.2 },
      { transform: 'rotate(-3deg)', offset: 0.4 },
      { transform: 'rotate(6deg)', offset: 0.6 },
      { transform: 'rotate(-2deg)', offset: 0.8 },
      { transform: HOME },
    ],
  },
  nod: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(swing),
      { transform: 'rotate(5deg) scaleY(.98)', offset: 0.4, easing: swing },
      { transform: 'rotate(-1.5deg)', offset: 0.75, easing: swing },
      { transform: HOME },
    ],
  },
  /** Spins on its rod, looks behind, and spins back. */
  look: {
    kind: 'body',
    ms: 1200,
    frames: [
      from(swing),
      { transform: 'scaleX(-1)', offset: 0.22, easing: swing },
      { transform: 'scaleX(-1) rotate(2deg)', offset: 0.75, easing: swing },
      { transform: HOME },
    ],
  },
  droop: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(swing),
      { transform: 'rotate(8deg) scaleY(.96)', offset: 0.5, easing: swing },
      { transform: 'rotate(3deg) scaleY(.98)' },
    ],
  },
  sob: {
    kind: 'body',
    ms: time.show,
    frames: [
      from(swing),
      { transform: 'rotate(5deg) scaleY(.96)', offset: 0.2, easing: swing },
      { transform: 'rotate(2deg) scaleY(.99)', offset: 0.4, easing: swing },
      { transform: 'rotate(6deg) scaleY(.96)', offset: 0.6, easing: swing },
      { transform: 'rotate(2deg) scaleY(.99)', offset: 0.8, easing: swing },
      { transform: 'rotate(3deg) scaleY(.98)' },
    ],
  },
  lean: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(swing),
      { transform: 'rotate(6deg)', offset: 0.5, easing: swing },
      { transform: 'rotate(4deg)' },
    ],
  },
  slip: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(leave),
      { transform: 'rotate(17deg)', offset: 0.4, easing: swing },
      { transform: 'rotate(8deg)', offset: 0.7, easing: swing },
      { transform: 'rotate(12deg)' },
    ],
  },
  /** Thrown back by running into something. */
  bump: {
    kind: 'body',
    ms: time.settle,
    frames: [
      from(flick),
      { transform: 'translateX(-7cqw) rotate(-11deg)', offset: 0.3, easing: swing },
      { transform: 'translateX(-4cqw) rotate(4deg)', offset: 0.7, easing: swing },
      { transform: 'translateX(-4cqw)' },
    ],
  },
};

/** With less movement, arriving and leaving are fades, and any other move is only the pose it ends in. */
function calmed(kind: Kind, frames: Keyframe[]): Keyframe[] {
  if (kind === 'in') return [{ opacity: 0 }, { opacity: 1 }];
  if (kind === 'out') return [{ opacity: 1 }, { opacity: 0 }];
  const pose = frames.at(-1)?.transform ?? HOME;
  return [{ transform: pose }, { transform: pose }];
}

/** Runs a named move on a puppet, or on any element. It starts at the pose the last one ended in and holds its own. */
export function move(puppet: Element, name: Move): Animation {
  const { kind, ms, frames } = moves[name];
  const target = (kind === 'body' && puppet.querySelector('.body')) || puppet;
  return target.animate(still() ? calmed(kind, frames) : frames, {
    duration: still() ? FADE : ms,
    fill: 'both',
  });
}

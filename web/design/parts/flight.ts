/**
 * How the kite flies: its string tightens on the voice, and its height keeps the time.
 * Places are in px from where the string is held, so up is negative.
 */

/** What the kite answers to. A recorder is one. */
export type Voice = {
  /** Seconds of talking so far. */
  readonly said: number;
  talking(): boolean;
  /** 0 to 1. */
  level(): number;
};

export type Place = { x: number; y: number; turn: number; scale: number };

/** Half of the kite, corner to corner, before it is scaled. */
const HALF = 120;
/** The string is at least this long. */
const STRING = 58;
/** Room between the kite and the words above it. */
const CLEAR = 20;
/** A quiet as long as this, in seconds, and the next word pulls on the string. */
const PAUSE = 0.35;

/** Goes towards a value, by a share of what is left. */
const towards = (from: number, to: number, share: number) => from + (to - from) * Math.min(1, share);

/** `calm` is for less movement: no swaying, and it climbs in five steps. */
export function newFlight(calm: boolean) {
  let phase = 0;
  let pull = 0;
  let slack = 1;
  let tug = 0;
  let quiet = 0;

  return {
    /** `secs` have passed. */
    step(secs: number, voice?: Voice) {
      const dt = Math.min(0.05, secs);
      const talking = voice?.talking() ?? false;
      const level = voice?.level() ?? 0;
      if (talking && quiet > PAUSE) tug = 1;
      quiet = talking ? 0 : quiet + dt;
      phase += dt;
      pull = towards(pull, level, dt * (level > pull ? 20 : 6));
      slack = towards(slack, talking ? 0.06 + (1 - pull) * 0.16 : 1, dt * (talking ? 16 : 5));
      tug = towards(tug, 0, dt * 7);
    },
    /** `share` of the time is used, and `sky` px are free above the hand. */
    place(share: number, sky: number): Place {
      const scale = Math.max(0.5, Math.min(0.8, sky / 440));
      const low = -HALF * scale - STRING;
      const high = Math.min(low, -sky + HALF * scale + CLEAR);
      const used = Math.min(1, calm ? Math.floor(share * 5) / 5 : share);
      const y = low + (high - low) * used - tug * 10;
      if (calm) return { x: 0, y, turn: 6, scale };
      const sway = Math.sin(phase * 0.9);
      return {
        x: sway * 9,
        y: y + Math.sin(phase * 2) * 5 * slack,
        turn: 6 + pull * 9 + sway * 2.5,
        scale,
      };
    },
    /** The string, from the lowest corner of the kite to the hand, as an SVG path. */
    string({ x, y, turn, scale }: Place): string {
      const angle = (turn * Math.PI) / 180;
      const fromX = x - Math.sin(angle) * HALF * scale;
      const fromY = y + Math.cos(angle) * HALF * scale;
      const bow = 6 + slack * 46;
      const points = [
        [fromX, fromY],
        [fromX * 0.8 - bow, fromY * 0.64],
        [fromX * 0.2 + bow * 0.8, fromY * 0.34],
        [0, 0],
      ].map((point) => point.map((n) => n.toFixed(1)).join(' '));
      return `M${points[0]}C${points.slice(1).join(' ')}`;
    },
  };
}

export const toTransform = ({ x, y, turn, scale }: Place) =>
  `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

const STEPS = 18;

/** One curve from place to place, sampled, so that the speed never jumps. `sway` and `lift` are in px. */
export function curve(
  from: Place,
  to: Place,
  { sway, lift, ease }: { sway: number; lift: number; ease: (share: number) => number },
): Keyframe[] {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const share = i / STEPS;
    const far = ease(share);
    const swing = Math.sin(share * Math.PI * 2) * (1 - share * 0.4);
    const between = (a: number, b: number) => a + (b - a) * far;
    return {
      transform: toTransform({
        x: between(from.x, to.x) - sway * swing,
        y: between(from.y, to.y) - lift * Math.sin(share * Math.PI),
        turn: between(from.turn, to.turn) - sway * 0.4 * swing,
        scale: between(from.scale, to.scale),
      }),
    };
  });
}

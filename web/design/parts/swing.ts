import { still } from '../../stage/motion.ts';

/** The puppets are on rods, and a swipe shakes them: they lag behind the cloth, swing past it and stand still. */

/** A spring. `lean` is 0 when they stand still, and `speed` is how much it changes in a second. */
export type Swing = { lean: number; speed: number };

const STILL: Swing = { lean: 0, speed: 0 };
/** How hard the rod pulls back, and how soon it calms down. */
const PULL = 190;
const CALM = 10;
/** How far they lag behind a swipe of one reel a second, and the furthest they lag. */
const LAG = 0.4;
const FURTHEST = 1;

/** `swiped` is the speed of the reel, in reels a second, and `dt` is in seconds. */
export function swingOn({ lean, speed }: Swing, swiped: number, dt: number): Swing {
  const behind = Math.max(-FURTHEST, Math.min(FURTHEST, swiped * LAG));
  const faster = speed + ((behind - lean) * PULL - speed * CALM) * dt;
  const next = { lean: lean + faster * dt, speed: faster };
  const calm = !swiped && Math.abs(next.lean) < 0.01 && Math.abs(next.speed) < 0.08;
  return calm ? STILL : next;
}

/** For the furthest lean: in pixels, and in degrees. */
const DROP = 12;
const TURN = 7;

function pose(puppets: NodeListOf<HTMLElement>, { lean }: Swing): void {
  puppets.forEach((puppet, i) => {
    puppet.style.translate = lean ? `0 ${(lean * DROP).toFixed(1)}px` : '';
    puppet.style.rotate = lean ? `${(lean * (i % 2 ? -TURN : TURN)).toFixed(2)}deg` : '';
  });
}

/** `shake` gives them a push while nothing is scrolling. They stop by themselves. */
export function swings(el: HTMLElement) {
  const gone = new AbortController();
  let now = STILL;
  let top = el.scrollTop;
  let last = 0;
  let frame = 0;

  const step = (time: number) => {
    const dt = Math.min(0.032, Math.max(0.004, (time - last) / 1000));
    last = time;
    const was = top;
    top = el.scrollTop;
    now = swingOn(now, (top - was) / dt / (el.clientHeight || 1), dt);
    pose(el.querySelectorAll<HTMLElement>('.b-actor:not([hidden])'), now);
    frame = now === STILL ? 0 : requestAnimationFrame(step);
  };

  const start = () => {
    if (frame || still()) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };
  el.addEventListener('scroll', start, { passive: true, signal: gone.signal });

  return {
    shake(push: number) {
      now = { ...now, speed: now.speed + push };
      start();
    },
    destroy() {
      gone.abort();
      cancelAnimationFrame(frame);
    },
  };
}

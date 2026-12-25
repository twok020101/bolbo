import { useEffect, useRef } from 'preact/hooks';
import { TALK } from '../../../shared/limits.ts';
import { ease, still, time } from '../../stage/motion.ts';
import { curve, newFlight, type Place, toTransform, type Voice } from './flight.ts';
import './kite.css';

type Props = {
  /** What it listens to, while the microphone is open. */
  voice?: Voice;
  /** The time is nearly used up: the string gets thicker. */
  near: boolean;
  /** It comes out of the page that was just read. */
  fold: boolean;
  /** It flies off, and says when it is gone. */
  away: boolean;
  onGone: () => void;
};

/** Proof that Bolbo is listening. It fills the space between the words and the voice button, which holds its string. */
export function Kite({ voice, near, fold, away, onGone }: Props) {
  const sky = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const kite = useRef<HTMLDivElement>(null);
  const string = useRef<SVGPathElement>(null);
  const flying = useRef<ReturnType<typeof fly>>(null);
  const hears = useRef(voice);
  hears.current = voice;

  useEffect(() => {
    if (!sky.current || !sheet.current || !kite.current || !string.current) return;
    const parts = { sky: sky.current, sheet: sheet.current, kite: kite.current, string: string.current };
    flying.current = fly(parts, () => hears.current, fold && !still());
    return flying.current.stop;
  }, [fold]);

  useEffect(() => {
    if (away) flying.current?.leave(onGone);
  }, [away]);

  return (
    <>
      <div class="b-sheet" ref={sheet} hidden />
      <div class="b-sky" ref={sky}>
        <svg class="b-string" data-near={near} aria-hidden="true">
          <path ref={string} />
        </svg>
        <div class="b-kite" ref={kite}>
          <i class="base" />
          {CREASES.map((_, i) => (
            <div class="corner" key={i}>
              <i />
              <i />
            </div>
          ))}
          <svg class="bones" viewBox="0 0 240 240" aria-hidden="true">
            <path d="M120 0L0 120H120z" fill="var(--yellow)" />
            <path d="M120 0L240 120H120z" fill="var(--rani)" />
            <path d="M240 120L120 240V120z" fill="var(--yellow-shade)" />
            <path d="M0 120L120 240V120z" fill="var(--rani-shade)" />
            <path d="M120 236l-26 40h52z" fill="var(--rani)" />
            <path class="stick" d="M120 2V238M2 120Q120 22 238 120" />
          </svg>
        </div>
      </div>
    </>
  );
}

/** How far each corner of the square turns over its crease, clockwise from the top left. */
const CREASES = [
  ['-1,1,0', 180],
  ['1,1,0', 180],
  ['-1,1,0', -180],
  ['1,1,0', -180],
] as const;

/** The folded square, in px. */
const SQUARE = 240;

type Parts = { sky: HTMLElement; sheet: HTMLElement; kite: HTMLElement; string: SVGPathElement };

/** Moves the kite until it is stopped, whatever it is in the middle of. */
function fly({ sky, sheet, kite, string }: Parts, voice: () => Voice | undefined, fold: boolean) {
  const flight = newFlight(still());
  let moving: Animation[] = [];
  let height = sky.clientHeight;
  let place = flight.place(0, height);
  let frame = 0;
  let last = 0;

  const draw = () => {
    kite.style.transform = toTransform(place);
    string.setAttribute('d', flight.string(place));
  };
  const tick = (now: number) => {
    const hearing = voice();
    flight.step((now - last) / 1000, hearing);
    last = now;
    place = flight.place((hearing?.said ?? 0) / TALK, height);
    draw();
    frame = requestAnimationFrame(tick);
  };
  const begin = () => {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const measure = () => {
    height = sky.clientHeight;
  };
  addEventListener('resize', measure);

  /** Runs one movement. What waits for its end never goes on after a `halt`. */
  const run = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const animation = element.animate(frames, { fill: 'both', ...options });
    moving.push(animation);
    return new Promise<void>((resolve) => {
      animation.onfinish = () => resolve();
    });
  };
  const halt = () => {
    cancelAnimationFrame(frame);
    for (const animation of moving) animation.cancel();
    moving = [];
  };

  async function comeOutOfThePage() {
    const page = sheet.getBoundingClientRect();
    const hand = sky.getBoundingClientRect();
    const screen = sheet.offsetParent?.getBoundingClientRect() ?? page;
    const middle = screen.top + screen.height / 2;
    kite.style.visibility = string.style.visibility = 'hidden';
    const [left, top] = [(page.width - SQUARE) / 2, middle - SQUARE / 2 - page.top];
    const square = `translate(${left}px,${top}px) scale(${SQUARE / page.width},${SQUARE / page.height})`;
    await run(sheet, [{ transform: 'none' }, { transform: square }], { duration: 300, easing: ease.swing });

    const flat: Place = { x: 0, y: middle - hand.bottom, turn: 0, scale: 1 };
    kite.style.transform = toTransform(flat);
    kite.style.visibility = '';
    sheet.hidden = true;
    const bones = kite.querySelector('.bones');
    const corners = [...kite.querySelectorAll('.corner')].map((corner, i) => {
      const [axis, degrees] = CREASES[i] ?? CREASES[0];
      const turns = [0, degrees].map((angle) => ({ transform: `rotate3d(${axis},${angle}deg)` }));
      return run(corner, turns, { duration: 340, delay: i * 110, easing: ease.swing });
    });
    const appear = [
      { opacity: 0, transform: 'scale(.9)' },
      { opacity: 1, transform: 'none' },
    ];
    if (bones) corners.push(run(bones, appear, { duration: 200, delay: 670, easing: ease.flick }));
    await Promise.all(corners);

    const smooth = (share: number) => share * share * (3 - 2 * share);
    const down = curve(flat, place, { sway: 38, lift: 54, ease: smooth });
    await run(kite, down, { duration: time.show });
    fromHere();
    void run(string, [{ opacity: 0 }, { opacity: 1 }], { duration: time.swap });
  }

  /** The whole kite, on its string, wherever the fold was. */
  const fromHere = () => {
    halt();
    sheet.hidden = true;
    kite.removeAttribute('data-open');
    kite.style.visibility = string.style.visibility = '';
    draw();
  };

  draw();
  if (fold) {
    sheet.hidden = false;
    kite.setAttribute('data-open', '');
    void comeOutOfThePage().then(begin);
  } else {
    begin();
  }

  return {
    /** Off to the right, and its string falls. */
    leave(onGone: () => void) {
      fromHere();
      if (still()) return onGone();
      const fall = [
        { transform: 'none', opacity: 1 },
        { transform: 'translateY(70px)', opacity: 0 },
      ];
      void run(string, fall, { duration: time.swap, easing: ease.leave });
      const { y, scale } = place;
      const off = { x: sky.clientWidth / 2 + HIDDEN, y: y - 40, turn: 50, scale: scale * 0.8 };
      const away = curve(place, off, { sway: 40, lift: -22, ease: (share) => share * share });
      void run(kite, away, { duration: 760 }).then(onGone);
    },
    stop() {
      halt();
      removeEventListener('resize', measure);
    },
  };
}

/** Px past the edge of the screen, where none of the kite is seen. */
const HIDDEN = 120;

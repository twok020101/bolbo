import { still } from '../../stage/motion.ts';

/**
 * Turns a tall column of full-height reels into a feed. One push is one reel, however hard it was: with a thumb, a
 * wheel, a trackpad, a mouse or the keys. The scrolling itself is the browser's own, with the snapping in reels.css.
 */

/**
 * Only three reels exist: the one that landed last, which is `middle`, and its neighbours. New ones are built when a
 * reel lands, because that is heavy work. But when two swipes come quickly, there would be nothing to see.
 */
export const middleOf = (middle: number | undefined, at: number): number =>
  middle === undefined || Math.abs(at - middle) > 1 ? at : middle;

/** Before the first one has landed it is alone, so that it starts sooner. */
export const exists = (i: number, at: number, middle: number | undefined): boolean =>
  middle === undefined ? i === at : Math.abs(i - middle) <= 1;

type Listener = {
  /** Another reel is more than half in view. */
  onAt(at: number): void;
  /** The scrolling has stopped. Heavy work waits for this, so that it never slows a swipe down. */
  onRest(at: number): void;
};

export type Swipe = {
  /** 1 is the next reel, -1 the one before. */
  go(by: number): void;
  destroy(): void;
};

/** Nothing has scrolled for this long, so the reel has landed. All times are in milliseconds. */
const REST = 160;

/** A flick goes at least this far, in pixels, and this fast, in pixels a millisecond. */
const FLICK = { far: 30, fast: 0.2 };
/** By then the browser has decided where a flick ends. */
const DECIDED = 50;

/** One push with a wheel can't bring two reels, and a trackpad goes on rolling after the fingers have left it. */
const PUSH = { long: 520, pause: 150, least: 4 };
/** Some wheels count in lines. In pixels. */
const LINE = 30;

/** A mouse that was dragged this far, in pixels, was not clicking. */
const DRAG = 40;
/** The click that ends a drag comes within this time. */
const CLICK = 300;

const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };

/** `el` holds nothing but the reels. */
export function swipe(el: HTMLElement, start: number, { onAt, onRest }: Listener): Swipe {
  const gone = new AbortController();
  const { signal } = gone;
  // On a laptop a reel is less high than the feed, so that the next one looks in.
  const heightNow = () => el.firstElementChild?.getBoundingClientRect().height || el.clientHeight || 1;
  let height = heightNow();
  let at = start;
  /** Where a push is taking us, until we are there. */
  let goal: number | undefined;
  let finger: { y: number; time: number; at: number } | undefined;
  let resting: ReturnType<typeof setTimeout> | undefined;

  const inside = (i: number) => Math.max(0, Math.min(el.childElementCount - 1, i));
  const show = (i: number, behavior: ScrollBehavior) => el.scrollTo({ top: i * height, behavior });

  const rest = () => {
    // A finger that holds a reel still hasn't let go of it.
    if (finger) return;
    goal = undefined;
    onRest(at);
  };
  const restSoon = () => {
    clearTimeout(resting);
    resting = setTimeout(rest, REST);
  };

  const go = (by: number) => {
    const from = goal ?? at;
    const to = inside(from + by);
    if (to === from) return;
    goal = to;
    show(to, still() ? 'instant' : 'smooth');
    if (still()) el.children[to]?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REST });
  };

  el.addEventListener(
    'scroll',
    () => {
      // The window changed, and `sized` brings the same reel back. Until then the scrolling means nothing.
      if (heightNow() !== height) return;
      const now = inside(Math.round(el.scrollTop / height));
      if (now !== at) {
        at = now;
        onAt(at);
      }
      restSoon();
    },
    { passive: true, signal },
  );

  /* Thumb */
  el.addEventListener(
    'touchstart',
    ({ touches: [touch, second], timeStamp }) => {
      goal = undefined;
      finger = touch && !second ? { y: touch.clientY, time: timeStamp, at } : undefined;
    },
    { passive: true, signal },
  );
  el.addEventListener(
    'touchend',
    ({ changedTouches: [touch], timeStamp }) => {
      if (!finger || !touch) return;
      const { y, time, at: from } = finger;
      finger = undefined;
      restSoon();
      const far = y - touch.clientY;
      if (Math.abs(far) < FLICK.far || Math.abs(far) < FLICK.fast * (timeStamp - time)) return;
      const left = el.scrollTop;
      setTimeout(() => {
        if (signal.aborted || finger || at !== from) return;
        const now = el.scrollTop;
        // A short flick is a swipe too, but the browser takes the reel back. Then we go on in its direction.
        const takenBack = (now - left) * far <= 0 || (at * height - now) * far > 1;
        if (takenBack) go(Math.sign(far));
      }, DECIDED);
    },
    { passive: true, signal },
  );
  el.addEventListener(
    'touchcancel',
    () => {
      finger = undefined;
      restSoon();
    },
    { passive: true, signal },
  );

  /* Wheel and trackpad */
  let push = { time: Number.NEGATIVE_INFINITY, far: 0, until: 0 };
  el.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const time = event.timeStamp;
      const far = Math.abs(event.deltaY) * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE);
      const isNew = time - push.time > PUSH.pause || far > push.far * 1.5 + 3;
      const counts = isNew && far >= PUSH.least && time >= push.until;
      push = { time, far, until: counts ? time + PUSH.long : push.until };
      if (counts) go(Math.sign(event.deltaY));
    },
    { passive: false, signal },
  );

  /* A mouse can drag like a thumb */
  let pressed: number | undefined;
  let dragged = Number.NEGATIVE_INFINITY;
  el.addEventListener(
    'pointerdown',
    (event) => {
      pressed = event.pointerType === 'mouse' ? event.clientY : undefined;
    },
    { signal },
  );
  el.addEventListener(
    'pointerup',
    (event) => {
      const far = pressed === undefined ? 0 : pressed - event.clientY;
      pressed = undefined;
      if (Math.abs(far) < DRAG) return;
      dragged = event.timeStamp;
      go(Math.sign(far));
    },
    { signal },
  );
  el.addEventListener(
    'click',
    (event) => {
      if (event.timeStamp - dragged > CLICK) return;
      event.stopPropagation();
      event.preventDefault();
    },
    { capture: true, signal },
  );
  el.addEventListener('dragstart', (event) => event.preventDefault(), { signal });

  addEventListener(
    'keydown',
    (event) => {
      const by = KEYS[event.key];
      const here =
        event.target === document.body ||
        (event.target instanceof Element && (el.contains(event.target) || event.target.closest('nav')));
      if (!by || !here || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      go(by);
    },
    { signal },
  );

  // After the phone was turned, the same reel is still on screen.
  const sized = new ResizeObserver(() => {
    const was = height;
    height = heightNow();
    if (height === was) return;
    show(goal ?? at, 'instant');
    restSoon();
  });
  sized.observe(el);
  show(at, 'instant');
  restSoon();

  return {
    go,
    destroy() {
      gone.abort();
      sized.disconnect();
      clearTimeout(resting);
    },
  };
}

import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ease, still } from '../../stage/motion.ts';
import { swings } from './swing.ts';
import { exists, middleOf, type Swipe, swipe } from './swipe.ts';
import './reels.css';
import { useWide } from './wide.ts';

/**
 * Where a reel is: on screen when the feed opens, on screen after a swipe, on its way out while the scrolling hasn't
 * stopped, or waiting next to the one on screen.
 */
export type Place = 'opening' | 'on' | 'leaving' | 'near';

type Props = {
  label: string;
  /** Beside the feed on a laptop, where nobody has a thumb to swipe with. */
  ways: { back: string; on: string };
  count: number;
  start: number;
  /** For someone who has never swiped: after a while the next reel looks in from below. */
  hint: boolean;
  /** Another reel is on screen. */
  onAt: (at: number) => void;
  /** It has come to rest, also when the feed opens. */
  onRest: (at: number) => void;
  children: (i: number, place: Place, next: () => void) => ComponentChildren;
};

/** Tellings to swipe through, one full screen at a time. It never moves on by itself. */
export function Reels({ label, ways, count, start, hint, onAt, onRest, children }: Props) {
  const wide = useWide();
  const box = useRef<HTMLDivElement>(null);
  const swiping = useRef<Swipe>(undefined);
  const [at, setAt] = useState(start);
  /** Undefined until the first reel has landed: it is built alone, so that it starts sooner. */
  const [middle, setMiddle] = useState<number>();
  const focusLeft = useRef(false);
  const listener = useRef({ onAt, onRest });
  listener.current = { onAt, onRest };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const swiper = swipe(el, start, {
      onAt(now) {
        setAt(now);
        setMiddle((was) => middleOf(was, now));
        listener.current.onAt(now);
      },
      onRest(now) {
        focusLeft.current = el.contains(document.activeElement) && el !== document.activeElement;
        setMiddle(now);
        listener.current.onRest(now);
      },
    });
    swiping.current = swiper;
    const puppets = swings(el);
    // On a laptop its edge is always there.
    const stopHint = hint && !wide ? lookIn(el, start, puppets.shake) : undefined;
    return () => {
      stopHint?.();
      puppets.destroy();
      swiper.destroy();
    };
  }, []);

  // Whoever uses the keys goes on in the reel that came, not in the one that left.
  useEffect(() => {
    const reel = box.current?.children[at];
    if (!focusLeft.current || !reel || reel.contains(document.activeElement)) return;
    reel.querySelector<HTMLElement>('[role=button], h1')?.focus({ preventScroll: true });
  }, [middle]);

  // The browser would scroll to the next reel. A video is paused with this key everywhere else.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || (event.target !== box.current && event.target !== document.body)) return;
      event.preventDefault();
      box.current?.children[at]?.querySelector<HTMLElement>('[role=button]')?.click();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [at]);

  // The edge of the next reel looks in from below on a laptop. For a mouse only: the keys have their own way there.
  useEffect(() => {
    const onEdge = ({ target, clientY }: MouseEvent) => {
      const reel = box.current?.children[at];
      if (target === box.current && reel && clientY > reel.getBoundingClientRect().bottom) next();
    };
    box.current?.addEventListener('click', onEdge);
    return () => box.current?.removeEventListener('click', onEdge);
  }, [at]);

  /** What a mouse has pressed keeps the focus, but its keys are for the feed. */
  const step = (by: number) => (event: MouseEvent) => {
    swiping.current?.go(by);
    if (event.detail) box.current?.focus({ preventScroll: true });
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    box.current?.dispatchEvent(new WheelEvent('wheel', event));
  };

  const next = () => swiping.current?.go(1);
  const placeOf = (i: number): Place => {
    if (i === at) return middle === undefined ? 'opening' : 'on';
    return at === middle ? 'near' : 'leaving';
  };

  return (
    <>
      <div class="b-reels" role="feed" aria-label={label} tabIndex={-1} ref={box}>
        {Array.from({ length: count }, (_, i) => (
          <article
            key={i}
            class="b-reel"
            aria-posinset={i + 1}
            aria-setsize={count}
            inert={i !== at && i !== middle}
          >
            {exists(i, at, middle) && children(i, placeOf(i), next)}
          </article>
        ))}
      </div>
      {wide && count > 1 && (
        <nav class="b-ways" onWheel={onWheel}>
          <button type="button" disabled={at === 0} onClick={step(-1)}>
            <span aria-hidden="true">↑</span> {ways.back}
          </button>
          <button type="button" disabled={at === count - 1} onClick={step(1)}>
            <span aria-hidden="true">↓</span> {ways.on}
          </button>
        </nav>
      )}
    </>
  );
}

/** The same place, before there is a feed. */
export const OneReel = ({ children }: { children: ComponentChildren }) => (
  <div class="b-reels">
    <div class="b-reel">{children}</div>
  </div>
);

/** When the next reel looks in, for how long, and how hard that shakes the puppets. In milliseconds. */
const HINT = { after: 2600, long: 1300, push: 9 };
const PEEK: Keyframe[] = [
  { transform: 'none', easing: ease.flick },
  { transform: 'translateY(-84px)', offset: 0.38, easing: ease.swing },
  { transform: 'translateY(-76px)', offset: 0.62, easing: ease.leave },
  { transform: 'translateY(6px)', offset: 0.88, easing: ease.swing },
  { transform: 'none' },
];

/** The only hint that there is more. It stays away once they have touched the feed. */
function lookIn(el: HTMLElement, at: number, shake: (push: number) => void): () => void {
  const touched = new AbortController();
  const { signal } = touched;
  let looking: Animation[] = [];
  const timer = setTimeout(() => {
    if (still() || !el.children[at + 1]) return;
    looking = [at, at + 1].flatMap((i) => el.children[i]?.animate(PEEK, { duration: HINT.long }) ?? []);
    shake(HINT.push);
  }, HINT.after);
  const stop = () => {
    clearTimeout(timer);
    for (const animation of looking) animation.cancel();
    touched.abort();
  };
  for (const touch of ['pointerdown', 'wheel', 'keydown'])
    el.addEventListener(touch, stop, { passive: true, signal });
  return stop;
}

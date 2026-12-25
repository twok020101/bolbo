import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { ease, still, time } from '../../stage/motion.ts';
import { Flap } from './buttons.tsx';
import './hearts.css';

type Props = {
  /** What their telling did. */
  children: ComponentChildren;
  fold: ComponentChildren;
  onFold: () => void;
  /** Hearts that this phone hasn't shown yet. They fly from the telling's tile into the fold. */
  fresh: number;
  from: RefObject<HTMLElement | null>;
  onLanded: () => void;
};

/** More than this would be a crowd. */
const MOST = 3;
/** The page is read first. In milliseconds. */
const READ = 1000;

/** A thank-you that turns into reading. */
export function HeartsRow({ children, fold, onFold, fresh, from, onLanded }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const flap = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!fresh) return;
    let left = false;
    const timer = setTimeout(async () => {
      if (row.current && flap.current && from.current && !still())
        await fly(Math.min(fresh, MOST), from.current, row.current, flap.current);
      if (!left) onLanded();
    }, READ);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [fresh]);
  return (
    <div class="b-row" ref={row}>
      <div aria-live="polite">{children}</div>
      <Flap onClick={onFold} flapRef={flap}>
        {fold}
      </Flap>
    </div>
  );
}

const HEART =
  '<svg viewBox="0 0 32 30" aria-hidden="true"><path d="M16 27L4 15C0 10 2 3 9 3c3.500 0 6 2.500 7 5 1-2.500 3.500-5 7-5 7 0 9 7 5 12z"/></svg>';

/** One after another they rise from the tile, and land in the fold, which gives a little. */
async function fly(count: number, tile: HTMLElement, row: HTMLElement, flap: HTMLElement) {
  const [start, frame, end] = [tile, row, flap].map((element) => element.getBoundingClientRect());
  if (!start || !frame || !end) return;
  const x = start.left - frame.left + start.width / 2 - 13;
  const y = start.top - frame.top + start.height * 0.3;
  const across = frame.width / 2 - 13 - x;
  const up = end.top - frame.top + 30 - y;
  const landed = Array.from({ length: count }, async (_, i) => {
    const heart = document.createElement('span');
    heart.className = 'fly';
    heart.innerHTML = HEART;
    heart.style.left = `${x}px`;
    heart.style.top = `${y}px`;
    row.append(heart);
    const side = i % 2 ? 12 : -12;
    await heart.animate(
      [
        { transform: 'scale(0)', easing: ease.flick },
        {
          transform: `translate(${side}px,-14px) scale(1.25) rotate(${side / 2}deg)`,
          offset: 0.4,
          easing: ease.leave,
        },
        { transform: `translate(${across}px,${up}px) scale(.8)` },
      ],
      { duration: 560, delay: i * 280, fill: 'both' },
    ).finished;
    heart.remove();
  });
  await Promise.all(landed);
  await flap.animate(
    [{ transform: 'none' }, { transform: 'scaleY(1.16)', offset: 0.4 }, { transform: 'none' }],
    { duration: time.enter, easing: ease.flick },
  ).finished;
}

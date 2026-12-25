import { useRef } from 'preact/hooks';
import { ease, still, time } from '../../stage/motion.ts';
import './heart.css';

/** Drawn in a box of 32 by 30. */
export const HEART = 'M16 27L4 15C0 10 2 3 9 3c3.5 0 6 2.5 7 5 1-2.5 3.5-5 7-5 7 0 9 7 5 12z';

const BEAT: Keyframe[] = [
  { transform: 'none' },
  { transform: 'scale(.72)', offset: 0.2 },
  { transform: 'scale(1.3) rotate(-12deg)', offset: 0.5 },
  { transform: 'rotate(6deg)', offset: 0.76 },
  { transform: 'none' },
];

type Props = {
  label: string;
  on: boolean;
  /** Who liked it: "You and 3 others". Only once this person is one of them. */
  liked?: string;
  onTap: (on: boolean) => void;
};

/** A thank-you. No number until they tap it. */
export function Heart({ label, on, liked, onTap }: Props) {
  const icon = useRef<SVGSVGElement>(null);
  const tap = () => {
    if (!on && !still()) icon.current?.animate(BEAT, { duration: time.enter, easing: ease.flick });
    onTap(!on);
  };
  return (
    <button
      type="button"
      class="b-heart"
      aria-pressed={on}
      aria-label={liked ? `${label}, ${liked}` : label}
      onClick={tap}
    >
      <svg ref={icon} viewBox="0 0 32 30" aria-hidden="true">
        <path d={HEART} />
      </svg>
      {liked && <span>{liked}</span>}
    </button>
  );
}

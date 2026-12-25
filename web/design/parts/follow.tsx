import { useRef } from 'preact/hooks';
import { ease, still, time } from '../../stage/motion.ts';
import './follow.css';

const WOBBLE: Keyframe[] = [
  { transform: 'none' },
  { transform: 'rotate(-5deg)', offset: 0.35 },
  { transform: 'rotate(2deg)', offset: 0.7 },
  { transform: 'none' },
];

type Props = { labels: { off: string; on: string }; on: boolean; onTap: (on: boolean) => void };

/** Their next part will be the first reel. */
export function Follow({ labels, on, onTap }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const tap = () => {
    if (!still()) button.current?.animate(WOBBLE, { duration: time.enter, easing: ease.swing });
    onTap(!on);
  };
  return (
    <button type="button" class="b-follow" aria-pressed={on} ref={button} onClick={tap}>
      {on ? labels.on : labels.off}
    </button>
  );
}

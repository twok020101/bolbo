import { useEffect, useRef } from 'preact/hooks';
import type { Film } from '../../../shared/telling.ts';
import { type Lamp, mount } from '../../stage/stage.ts';
import './video.css';

type Props = {
  film: Film;
  /** Where it begins the first time, in seconds. A tap after the end plays all of it. */
  from?: number;
  lamp?: Lamp;
  /** For screen readers: whose telling this is. */
  label: string;
  onPlay?: () => void;
  onEnd?: () => void;
};

/** A film that fills the space it is given. It starts by itself, and ends when it leaves the screen. */
export function Video({ film, from = 0, lamp, label, onPlay, onEnd }: Props) {
  const box = useRef<HTMLDivElement>(null);
  // The same film, asked for again, plays on.
  const tellings = film.map(({ id }) => id).join();
  useEffect(() => {
    if (!box.current) return;
    const player = mount(box.current, film, { lamp, label, posed: true, onPlay, onEnd });
    player.seek(from);
    player.play();
    return player.destroy;
  }, [tellings]);
  return (
    <div class="b-video">
      <div ref={box} />
    </div>
  );
}

import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { Lamp } from '../../stage/stage.ts';
import './reel.css';

type Props = {
  /** The stage, and what lies on it. */
  video: ComponentChildren;
  /** The fold, which always shows under the video. */
  fold?: ComponentChildren;
  /** What else is on the page. */
  children?: ComponentChildren;
  /** How far the page has come up: its top edge shows, all that is on it, or it is opening over the video. */
  page: 'edge' | 'up' | 'open';
};

/** Around the last line on the page, in pixels. */
const MARGIN = 6;
/** The video never gets smaller than this. */
const SMALLEST = 0.2;

/** One reel: the video, and under it the page it was told from. */
export function Reel({ video, fold, children, page }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);

  // As far as the words on it need, which nobody knows before they are there.
  const rise = () => {
    if (page !== 'up' || !frame.current || !cloth.current || !sheet.current || !words.current) return;
    const edge = frame.current.clientHeight - sheet.current.offsetTop;
    const high = cloth.current.clientHeight;
    const needed = words.current.offsetHeight + MARGIN - edge;
    const up = Math.max(0, Math.min(needed, high * (1 - SMALLEST)));
    frame.current.style.setProperty('--up', `${up}px`);
    frame.current.style.setProperty('--small', String(1 - up / high));
  };
  useLayoutEffect(rise);
  // Also when they turn the phone.
  const latest = useRef(rise);
  latest.current = rise;
  useEffect(() => {
    if (!frame.current) return;
    const watcher = new ResizeObserver(() => latest.current());
    watcher.observe(frame.current);
    return () => watcher.disconnect();
  }, []);

  return (
    <div class="b-watch" data-page={page} ref={frame}>
      <div class="vid" ref={cloth}>
        {video}
      </div>
      <div class="floorpage" ref={sheet}>
        <div ref={words}>
          {fold}
          <div inert={page === 'edge'}>{children}</div>
        </div>
      </div>
    </div>
  );
}

/** The lamp is lit and nobody is on stage yet. */
export const EmptyStage = ({ lamp, label }: { lamp: Lamp; label: string }) => (
  <div class="b-stage" data-lamp={lamp} role="status" aria-label={label}>
    <div class="cloth" />
    <div class="floor" />
  </div>
);

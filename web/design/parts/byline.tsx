import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import './byline.css';

type Props = {
  name: string;
  /** Story and part. */
  what: string;
  /** What to know before watching: that it isn't the teller's own voice, or that it tells more than they have read. */
  notes?: string[];
  /** The Follow button. */
  children?: ComponentChildren;
};

/** Who is telling, on an ink plate over the video. `--plate`, on what it lies on, is how far down it reaches. */
export function Byline({ name, what, notes = [], children }: Props) {
  const plate = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const it = plate.current;
    const under = it?.parentElement;
    if (!it || !under) return;
    const measured = new ResizeObserver(() =>
      under.style.setProperty('--plate', `${it.offsetTop + it.offsetHeight}px`),
    );
    measured.observe(it);
    return () => measured.disconnect();
  }, []);
  return (
    <div class="b-byline" ref={plate}>
      <div class="who">
        <b>{name}</b>
        <span>{what}</span>
        {notes.map((note) => (
          <small key={note}>{note}</small>
        ))}
      </div>
      {children}
    </div>
  );
}

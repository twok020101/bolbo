import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import './byline.css';

type Props = {
  name: string;
  /** For a teller who is no person. It stays on the smallest screens. */
  ai?: string;
  /** Story and part. */
  what: string;
  /** What to know before watching: that it isn't the teller's own voice, or that it tells more than they have read. */
  notes?: string[];
  /** The Follow button. */
  children?: ComponentChildren;
};

/** `--plate`, on what this plate lies on, is how far down it reaches. */
export function usePlate<Plate extends HTMLElement>() {
  const plate = useRef<Plate>(null);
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
  return plate;
}

/** Who is telling, on an ink plate over the video. */
export function Byline({ name, ai, what, notes = [], children }: Props) {
  const plate = usePlate<HTMLDivElement>();
  return (
    <div class="b-byline" ref={plate}>
      <div class="who">
        <div class="name">
          <b>{name}</b>
          {ai && <small>{ai}</small>}
        </div>
        <span>{what}</span>
        {notes.map((note) => (
          <small key={note}>{note}</small>
        ))}
      </div>
      {children}
    </div>
  );
}

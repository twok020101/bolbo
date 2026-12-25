import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { type Lamp, poster } from '../../stage/stage.ts';
import './tile.css';

type Props = {
  story: string;
  part: number;
  lamp?: Lamp;
  label: string;
  /** What became of it. */
  note?: string;
  onClick: () => void;
  tileRef?: Ref<HTMLButtonElement>;
};

/** Two side by side on a phone. */
export const Tiles = ({ children }: { children: ComponentChildren }) => <div class="b-tiles">{children}</div>;

/** A telling at rest: a still from its part, with its name below. */
export function Tile({ story, part, lamp, label, note, onClick, tileRef }: Props) {
  const still = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (still.current) poster(still.current, story, part, lamp);
  }, [story, part, lamp]);
  return (
    <button type="button" class="b-tile" onClick={onClick} ref={tileRef}>
      <div ref={still} />
      <span class="lbl">
        {label}
        {note && <b>{note}</b>}
      </span>
    </button>
  );
}

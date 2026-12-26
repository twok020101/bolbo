import type { ComponentChildren } from 'preact';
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

/** Who is telling, on an ink plate over the video. */
export const Byline = ({ name, what, notes = [], children }: Props) => (
  <div class="b-byline">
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

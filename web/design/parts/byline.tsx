import type { ComponentChildren } from 'preact';
import './byline.css';

type Props = {
  name: string;
  /** Story and part. */
  what: string;
  /** Whose voice it is, when it isn't the teller's own. */
  voice?: string;
  /** The Follow button. */
  children?: ComponentChildren;
};

/** Who is telling, on an ink plate over the video. */
export const Byline = ({ name, what, voice, children }: Props) => (
  <div class="b-byline">
    <div class="who">
      <b>{name}</b>
      {what}
      {voice && <small>{voice}</small>}
    </div>
    {children}
  </div>
);

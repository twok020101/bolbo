import type { ComponentChildren } from 'preact';
import { Asker } from './asker.tsx';
import './turn.css';

type Props = {
  title: string;
  line: string;
  /** Who turns to them: someone from this part. */
  story: string;
  part: number;
  /** He walks in when the reel does. */
  here: boolean;
  /** The fold that opens the book. */
  children: ComponentChildren;
};

/** The last reel is not a video: the story turns to whoever is watching. */
export const Turn = ({ title, line, story, part, here, children }: Props) => (
  <div class="b-turn">
    <h1 tabIndex={-1}>{title}</h1>
    <p>{line}</p>
    {here ? <Asker story={story} part={part} /> : <div class="b-asker" />}
    {children}
  </div>
);

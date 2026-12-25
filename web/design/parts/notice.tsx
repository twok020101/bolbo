import type { ComponentChildren } from 'preact';
import './notice.css';

type Props = {
  what: string;
  /** What is safe, and what to do now. */
  now?: string;
  /** Not read out by a screen reader, because the microphone would hear it. */
  quiet?: boolean;
  /** One button. */
  children?: ComponentChildren;
};

/** Takes the place of the content when something went wrong. */
export const Notice = ({ what, now, quiet, children }: Props) => (
  <div class="b-notice" role={quiet ? undefined : 'alert'}>
    <p>{what}</p>
    {now && <p>{now}</p>}
    {children}
  </div>
);

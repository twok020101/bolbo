import type { ComponentChildren } from 'preact';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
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

/** A piece of the app itself could not be fetched. Opening the page again also finds a newer Bolbo. */
export function NotLoaded() {
  const { offline, again } = words[useLang()].trouble;
  return (
    <Notice what={offline[0]} now={offline[1]}>
      <Button onClick={() => location.reload()}>{again}</Button>
    </Notice>
  );
}

import type { ComponentChildren } from 'preact';
import { useLang } from '../../session.ts';
import type { Missing } from '../../tellings.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import { Notice } from './notice.tsx';
import './trouble.css';

/**
 * Why something isn't here, or didn't happen, and what to do now. For what does not go on by itself once the
 * connection is back: they have to try again.
 */
export function Trouble({ why, children }: { why: Missing; children?: ComponentChildren }) {
  const { trouble } = words[useLang()];
  const [what, now] = trouble[why];
  return (
    <Notice what={what} now={why === 'offline' ? trouble.failed[1] : now}>
      {children}
    </Notice>
  );
}

type Again = { onAgain: () => void };

export const TryAgain = ({ why, onAgain }: { why: Missing } & Again) => (
  <Trouble why={why}>
    <Button onClick={onAgain}>{words[useLang()].trouble.again}</Button>
  </Trouble>
);

/** A piece of the app itself could not be fetched. Opening the page again also finds a newer Bolbo. */
export const NotLoaded = () => <TryAgain why="offline" onAgain={() => location.reload()} />;

/** Stands where the content will be: a word of patience, or why it isn't coming. */
export function NotYet({ why, onAgain }: { why?: Missing } & Again) {
  const { wait } = words[useLang()].me;
  return why ? (
    <TryAgain why={why} onAgain={onAgain} />
  ) : (
    <p class="b-wait" role="status">
      {wait}
    </p>
  );
}

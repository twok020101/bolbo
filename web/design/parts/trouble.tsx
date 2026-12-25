import { useLang } from '../../session.ts';
import type { Why } from '../../wait.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import { Notice } from './notice.tsx';
import './trouble.css';

type Props = { why: Why; onAgain: () => void };

/** Why something didn't happen, what is safe, and the way to try again. */
export function Trouble({ why, onAgain }: Props) {
  const { trouble } = words[useLang()];
  const [what, now] = trouble[why];
  return (
    <Notice what={what} now={now}>
      <Button onClick={onAgain}>{trouble.again}</Button>
    </Notice>
  );
}

/** Stands where the content will be: a word of patience, or why it isn't coming. */
export function NotYet({ why, onAgain }: Partial<Pick<Props, 'why'>> & Pick<Props, 'onAgain'>) {
  const { wait } = words[useLang()].me;
  return why ? (
    <Trouble why={why} onAgain={onAgain} />
  ) : (
    <p class="b-wait" role="status">
      {wait}
    </p>
  );
}

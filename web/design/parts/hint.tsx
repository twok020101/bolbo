import { useState } from 'preact/hooks';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import './hint.css';
import { PaperSlip } from './slip.tsx';

const NAME = 'bolbo-hint';

/** Whether they still have to be told how a page works. `done` is remembered on this phone. */
export function useHint(): { isOn: boolean; done: () => void } {
  const [isOn, setOn] = useState(() => localStorage.getItem(NAME) === null);
  const done = () => {
    if (!isOn) return;
    localStorage.setItem(NAME, 'seen');
    setOn(false);
  };
  return { isOn, done };
}

/** Three things that a page of paper can't do. It lies over the first page someone opens, until they do anything. */
export function HintSlip({ onDone }: { onDone: () => void }) {
  const { hint } = words[useLang()].read;
  const hasMouse = matchMedia('(hover: hover)').matches;
  return (
    <PaperSlip at="bottom" label={hint.title}>
      <div class="b-hint">
        <h2>{hint.title}</h2>
        <dl>
          {(hasMouse ? hint.mouse : hint.touch).map(([what, why]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{why}</dd>
            </div>
          ))}
        </dl>
        <Button onClick={onDone}>{hint.ok}</Button>
      </div>
    </PaperSlip>
  );
}

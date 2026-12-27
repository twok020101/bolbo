import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Thing } from '../../../shared/telling.ts';
import { card, drawingOf } from '../../stage/stage.ts';
import './card.css';

/** A drawing that takes longer than this, in milliseconds, is not waited for. Their word is a finished card too. */
const PATIENCE = 8000;
/** The word is read before the card turns over, in milliseconds. */
const READ = 1100;

/**
 * What they named, on paper. It turns over to our own drawing of it if we have one, while a line circles it until theirs
 * is there.
 * `thing` is undefined until we know what it is.
 */
export function AnswerCard({ said, thing }: { said: string; thing?: Thing }) {
  const box = useRef<HTMLDivElement>(null);
  const [late, setLate] = useState(false);
  const word = thing?.said ?? said;
  const drawing = !late && (!thing || thing.state === 'drawing');

  useEffect(() => {
    const timer = setTimeout(setLate, PATIENCE, true);
    return () => clearTimeout(timer);
  }, []);

  const paper = useMemo(() => card(word), [word]);
  useEffect(() => box.current?.replaceChildren(paper.el), [paper]);

  useEffect(() => {
    let turn: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    drawingOf(thing).then((picture) => {
      if (left || !picture) return;
      paper.draw(picture);
      turn = setTimeout(paper.turn, READ);
    });
    return () => {
      left = true;
      clearTimeout(turn);
    };
  }, [paper, thing?.name, thing?.picture]);

  return (
    <div class="b-answer">
      <div class="paper" ref={box} />
      {drawing && (
        <svg class="loop" viewBox="0 0 200 200" aria-hidden="true">
          <path
            pathLength="1"
            d="M100 6C168 2 198 40 195 98C192 164 150 196 94 194C34 192 4 156 6 96C8 40 46 6 108 9"
          />
        </svg>
      )}
    </div>
  );
}

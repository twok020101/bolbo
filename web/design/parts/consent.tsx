import { useEffect, useRef, useState } from 'preact/hooks';
import { consentWords } from '../../../shared/consent.ts';
import { agree, hasAgreed, useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button, Pair } from './buttons.tsx';
import './consent.css';

/**
 * Asks once, before anyone talks or types. `first(action)` runs the action at once when they have agreed before,
 * otherwise in the tap that agrees: a phone opens its microphone only inside a tap. Show `sheet` on the screen.
 */
export function useConsent() {
  const [waiting, setWaiting] = useState<() => void>();
  const first = (action: () => void) => (hasAgreed() ? action() : setWaiting(() => action));
  const close = () => setWaiting(undefined);
  const sheet = waiting && (
    <Sheet
      onNo={close}
      onYes={() => {
        agree();
        close();
        waiting();
      }}
    />
  );
  return { first, sheet };
}

function Sheet({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const lang = useLang();
  const text = words[lang].tell.agree;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog class="b-consent" ref={dialog} aria-labelledby="consent" onClose={onNo}>
      <h2 id="consent">{text.first}</h2>
      <p>{consentWords[lang]}</p>
      <Pair>
        <Button onClick={onYes}>{text.yes}</Button>
        <Button onClick={onNo}>{text.no}</Button>
      </Pair>
    </dialog>
  );
}

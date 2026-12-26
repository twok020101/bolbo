import { useState } from 'preact/hooks';
import { TYPED_LETTERS } from '../../../shared/limits.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import { useKeyboard } from './keyboard.ts';
import './write.css';

/** From here on they see how much room is left. */
const NEARLY_FULL = 60;

/** Room for a whole telling, for someone who can't or won't talk. */
export function WriteField({
  label,
  note,
  ok,
  tapped,
  onText,
}: {
  label: string;
  /** Whose voice it will be. */
  note: string;
  ok: string;
  /** A tap brought them here, so the keyboard comes too. */
  tapped: boolean;
  onText: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const box = useKeyboard<HTMLTextAreaElement>(tapped);
  const { tapToType, room } = words[useLang()];
  // The box takes more than fits. If it stopped by itself, the end of a pasted story would be lost without a word.
  const left = TYPED_LETTERS - text.trim().length;
  return (
    <form
      class="b-write"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && left >= 0) onText(text.trim());
      }}
    >
      <p role="status">{left > NEARLY_FULL ? note : room(left)}</p>
      <textarea
        ref={box}
        aria-label={label}
        placeholder={tapped ? undefined : tapToType}
        aria-invalid={left < 0}
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
      />
      <Button submit disabled={left < 0}>
        {ok}
      </Button>
    </form>
  );
}

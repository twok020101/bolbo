import { useState } from 'preact/hooks';
import { TYPED_LETTERS } from '../../../shared/limits.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import { useKeyboard } from './keyboard.ts';
import './write.css';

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
  const { tapToType } = words[useLang()];
  return (
    <form
      class="b-write"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onText(text.trim());
      }}
    >
      <p>{note}</p>
      <textarea
        ref={box}
        aria-label={label}
        placeholder={tapped ? undefined : tapToType}
        maxLength={TYPED_LETTERS}
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
      />
      <Button submit>{ok}</Button>
    </form>
  );
}

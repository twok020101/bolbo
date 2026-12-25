import { useEffect, useRef, useState } from 'preact/hooks';
import { TYPED_LETTERS } from '../../../shared/limits.ts';
import { Button } from './buttons.tsx';
import './write.css';

/** Room for a whole telling, for someone who can't or won't talk. */
export function WriteField({
  label,
  note,
  ok,
  onText,
}: {
  label: string;
  /** Under the box: whose voice it will be. */
  note: string;
  ok: string;
  onText: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <form
      class="b-write"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onText(text.trim());
      }}
    >
      <textarea
        ref={box}
        aria-label={label}
        maxLength={TYPED_LETTERS}
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
      />
      <p>{note}</p>
      <Button submit>{ok}</Button>
    </form>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import './field.css';

type Props = {
  label: string;
  /** Shown in the empty field. The label is then only for screen readers. */
  hint?: string;
  letters: number;
  autocomplete?: 'nickname';
  onLine: (line: string) => void;
};

/** One line to type, and OK. */
export function LineField({ label, hint, letters, autocomplete, onLine }: Props) {
  const [line, setLine] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      class="b-field"
      onSubmit={(event) => {
        event.preventDefault();
        if (line.trim()) onLine(line.trim());
      }}
    >
      <label>
        {!hint && label}
        <input
          ref={input}
          type="text"
          aria-label={hint && label}
          placeholder={hint}
          maxLength={letters}
          autocomplete={autocomplete ?? 'off'}
          value={line}
          onInput={(event) => setLine(event.currentTarget.value)}
        />
      </label>
      <Button submit>{words[useLang()].name.ok}</Button>
    </form>
  );
}

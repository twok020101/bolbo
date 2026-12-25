import { useState } from 'preact/hooks';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import { useKeyboard } from './keyboard.ts';
import './field.css';

type Props = {
  label: string;
  /** Shown in the empty field. The label is then only for screen readers. */
  hint?: string;
  letters: number;
  autocomplete?: 'nickname';
  /** A tap brought them here, so the keyboard comes too. */
  tapped: boolean;
  onLine: (line: string) => void;
};

/** One line to type, and OK. */
export function LineField({ label, hint, letters, autocomplete, tapped, onLine }: Props) {
  const [line, setLine] = useState('');
  const box = useKeyboard<HTMLInputElement>(tapped);
  const { name, tapToType } = words[useLang()];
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
          ref={box}
          type="text"
          aria-label={hint && label}
          placeholder={tapped ? hint : tapToType}
          maxLength={letters}
          autocomplete={autocomplete ?? 'off'}
          value={line}
          onInput={(event) => setLine(event.currentTarget.value)}
        />
      </label>
      <Button submit>{name.ok}</Button>
    </form>
  );
}

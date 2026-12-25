import { useState } from 'preact/hooks';
import { NAME_LETTERS } from '../../../shared/limits.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Button } from './buttons.tsx';
import './field.css';

/** Asked once, before someone's voice is shared for the first time. */
export function NameField({ onName }: { onName: (name: string) => void }) {
  const text = words[useLang()].name;
  const [name, setName] = useState('');
  return (
    <form
      class="b-field"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) onName(name.trim());
      }}
    >
      <label>
        {text.ask}
        <input
          type="text"
          maxLength={NAME_LETTERS}
          autocomplete="nickname"
          value={name}
          onInput={(event) => setName(event.currentTarget.value)}
        />
      </label>
      <Button submit>{text.ok}</Button>
    </form>
  );
}

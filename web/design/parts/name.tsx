import { NAME_LETTERS } from '../../../shared/limits.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { LineField } from './line.tsx';

/** Asked once, before someone's voice is shared for the first time. */
export const NameField = ({ tapped, onName }: { tapped: boolean; onName: (name: string) => void }) => (
  <LineField
    label={words[useLang()].name.ask}
    letters={NAME_LETTERS}
    autocomplete="nickname"
    tapped={tapped}
    onLine={onName}
  />
);

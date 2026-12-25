import type { Lang } from '../../../shared/story.ts';
import { setLang, useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { TextButton } from './buttons.tsx';

/** The way to the other language, for someone who can't read this one. */
export function OtherLang({ onLang = setLang }: { onLang?: (lang: Lang) => void }) {
  const lang = useLang();
  const other = lang === 'hi' ? 'en' : 'hi';
  return (
    <TextButton lang={other} onClick={() => onLang(other)}>
      {words[lang].otherLang}
    </TextButton>
  );
}

import type { Lang } from '../../../shared/story.ts';
import { setLang, useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { TextButton } from './buttons.tsx';
import { useWide } from './wide.ts';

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

/** The same at the foot of a page. On a laptop it stands in the top line of every screen. */
export const OtherLangBelow = () => (useWide() ? null : <OtherLang />);

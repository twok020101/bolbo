import { type Letters, setLetters } from '../../book/letters.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Choices, PaperSlip } from './slip.tsx';

/** In px, on the four buttons. */
const SIZES = [16, 20, 25, 30];

const nameOf = (lang: string) => new Intl.DisplayNames([lang], { type: 'language' }).of(lang) ?? lang;

type Props = Letters & { lang: string; langs: string[]; onLang: (lang: string) => void };

/** How the page looks, and in which language it is. */
export function LettersSlip({ size, night, lang, langs, onLang }: Props) {
  const { read } = words[useLang()];
  return (
    <PaperSlip at="top" label={read.letters}>
      <Choices
        label={read.size}
        now={size}
        onChoose={(size) => setLetters({ size })}
        options={SIZES.map((px, is) => ({
          is,
          name: read.sizes[is] ?? '',
          text: <span style={{ fontSize: `${px}px` }}>{read.letter}</span>,
        }))}
      />
      {langs.length > 1 && (
        <Choices
          label={read.pageLang}
          now={lang}
          onChoose={onLang}
          options={langs.map((is) => ({ is, name: nameOf(is), lang: is }))}
        />
      )}
      <Choices
        label={read.light}
        now={night ? 'night' : 'day'}
        onChoose={(is) => setLetters({ night: is === 'night' })}
        options={[
          { is: 'day', name: read.day },
          { is: 'night', name: read.night },
        ]}
      />
    </PaperSlip>
  );
}

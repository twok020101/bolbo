import { type Letters, setLetters } from '../../book/letters.ts';
import { useLang } from '../../session.ts';
import { languageName, words } from '../../words.ts';
import { Choices, PaperSlip } from './slip.tsx';

/** In px, on the four buttons. */
const SIZES = [16, 20, 25, 30];

/** How the page looks. */
export function LettersSlip({ size, night }: Letters) {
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

type TranslateProps = { lang: string; langs: string[]; onLang: (lang: string) => void };

/** The whole book in another language, and back. */
export function TranslateSlip({ lang, langs, onLang }: TranslateProps) {
  const { read } = words[useLang()];
  return (
    <PaperSlip at="top" label={read.pageLang}>
      <Choices
        label={read.pageLang}
        now={lang}
        onChoose={onLang}
        options={langs.map((is) => ({ is, name: languageName(is), lang: is }))}
      />
    </PaperSlip>
  );
}

import { type Book, type Spot, sectionsIn } from '../../../shared/book.ts';
import type { Mark } from '../../book/kept.ts';
import { useLang } from '../../session.ts';
import { chapterName, minutesFor, sectionName } from '../../stories.ts';
import { words } from '../../words.ts';
import { TextButton } from './buttons.tsx';
import './contents.css';
import { PaperSlip } from './slip.tsx';

type Props = {
  book: Book;
  /** The chapter that is open. */
  chapter: number;
  marks: Mark[];
  folds: Mark[];
  onGo: (chapter: number, at: Spot) => void;
  onTell: (n: number) => void;
};

/** The chapters, where one can tell without reading to there first, and everything the reader marked. */
export function ContentsSlip({ book, chapter, marks, folds, onGo, onTell }: Props) {
  const lang = useLang();
  const { read, minutes } = words[lang];
  return (
    <PaperSlip at="top" label={read.contents}>
      <h2>{read.chapters}</h2>
      <ol class="b-list">
        {book.chapters.map(({ words: count }, i) => {
          const each = i + 1;
          const sections = sectionsIn(book, each);
          const tellable = sections.filter((section) => section.tellable);
          return (
            <li key={each}>
              <button
                type="button"
                aria-current={each === chapter || undefined}
                onClick={() => onGo(each, [0, 0])}
              >
                <span>{chapterName(book, each, lang) || book.title[lang]}</span>
                <small>{minutes(minutesFor(count))}</small>
              </button>
              {tellable.map(({ n, from }) => (
                <div key={n} class="tell">
                  {/* A chapter in one piece is named above. */}
                  {sections.length > 1 && (
                    <button type="button" onClick={() => onGo(each, from)}>
                      {sectionName(book, n, lang)}
                    </button>
                  )}
                  <TextButton onClick={() => onTell(n)}>{read.tellNow}</TextButton>
                </div>
              ))}
            </li>
          );
        })}
      </ol>
      <h2>{read.marks}</h2>
      {marks.length + folds.length === 0 && <p>{read.noMarks}</p>}
      <ul class="b-list">
        {folds.map((fold) => (
          <li key={`fold ${fold.chapter} ${fold.at}`}>
            <button type="button" onClick={() => onGo(fold.chapter, fold.at)}>
              <span>
                <b>{read.folded}</b> <q lang={fold.lang}>{fold.t}</q>
              </span>
            </button>
          </li>
        ))}
        {marks.map((mark) => (
          <li key={`${mark.lang} ${mark.chapter} ${mark.at}`}>
            <button type="button" onClick={() => onGo(mark.chapter, mark.at)}>
              <q lang={mark.lang}>{mark.t}</q>
            </button>
          </li>
        ))}
      </ul>
    </PaperSlip>
  );
}

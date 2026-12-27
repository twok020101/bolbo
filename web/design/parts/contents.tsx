import { useState } from 'preact/hooks';
import { type Book, type Spot, sectionsIn } from '../../../shared/book.ts';
import { COLOURS, type Mark } from '../../book/kept.ts';
import { useLang } from '../../session.ts';
import { chapterName, minutesFor, sectionName } from '../../stories.ts';
import { words } from '../../words.ts';
import { Button, TextButton } from './buttons.tsx';
import './contents.css';
import { Icon } from './icons.tsx';
import { Choices, PaperSlip } from './slip.tsx';

type Props = {
  book: Book;
  /** The chapter that is open. */
  chapter: number;
  marks: Mark[];
  folds: Mark[];
  onGo: (chapter: number, at: Spot) => void;
  onTell: (n: number) => void;
  /** Missing while there is nothing to tell yet. */
  onSoFar?: () => void;
};

/** The chapters, and beside them everything the reader highlighted. */
export function ContentsSlip({ marks, folds, onSoFar, ...rest }: Props) {
  const { read } = words[useLang()];
  const [list, setList] = useState<'chapters' | 'marks'>('chapters');
  const count = marks.length + folds.length;
  return (
    <PaperSlip at="top" label={read.contents}>
      {onSoFar && (
        <div class="b-look-back">
          <Button onClick={onSoFar}>{read.soFar}</Button>
        </div>
      )}
      <Choices
        label={read.contents}
        now={list}
        onChoose={setList}
        options={[
          { is: 'chapters', name: read.chapters },
          { is: 'marks', name: count ? `${read.marks} (${count})` : read.marks },
        ]}
      />
      {list === 'chapters' ? <Chapters {...rest} /> : <Marks marks={marks} folds={folds} onGo={rest.onGo} />}
    </PaperSlip>
  );
}

/** Those that can be told offer it here, so that nobody has to read up to there first. */
function Chapters({ book, chapter, onGo, onTell }: Omit<Props, 'marks' | 'folds' | 'onSoFar'>) {
  const lang = useLang();
  const { read, minutes } = words[lang];
  return (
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
  );
}

function Marks({ marks, folds, onGo }: Pick<Props, 'marks' | 'folds' | 'onGo'>) {
  const { read } = words[useLang()];
  if (marks.length + folds.length === 0) return <p class="b-none">{read.noMarks.join(' ')}</p>;
  return (
    <ul class="b-list">
      {folds.map((fold) => (
        <li key={`fold ${fold.chapter} ${fold.at}`}>
          <button type="button" class="kept" onClick={() => onGo(fold.chapter, fold.at)}>
            <Icon is="bookmark" isFull />
            <span>
              <b>{read.bookmark}</b> <q lang={fold.lang}>{fold.t}</q>
            </span>
          </button>
        </li>
      ))}
      {marks.map((mark) => (
        <li key={`${mark.lang} ${mark.chapter} ${mark.at} ${mark.letter}`}>
          <button type="button" class="kept" onClick={() => onGo(mark.chapter, mark.at)}>
            <i data-colour={mark.colour ?? COLOURS[0]} />
            <q lang={mark.lang}>{mark.t}</q>
          </button>
        </li>
      ))}
    </ul>
  );
}

import { useState } from 'preact/hooks';
import { type Block, type Book, compareSpots, type Spot, sectionAt, sentencesOf } from '../../shared/book.ts';
import { api } from '../api.ts';
import type { Held } from '../book/hold.ts';
import { useWaiting, withBook } from '../book/sent.ts';
import { otherThan, translate, translatedBlocks } from '../book/translated.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import type { Consent } from '../design/parts/consent.tsx';
import { PaperSlip } from '../design/parts/slip.tsx';
import '../design/parts/held.css';
import { useLang } from '../session.ts';
import { loadText } from '../stories.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';

type Props = {
  book: Book;
  chapter: number;
  /** The chapter in the writer's own words, or as we retold it in the page's language. */
  blocks: Block[];
  /** Of the page. */
  lang: string;
  held: Held;
  /** All of it is marked already. */
  marked: boolean;
  onMark: () => void;
  /** Before anything that our server has to do. */
  first: Consent['first'];
  /** Where there is room, so that what is held stays in sight. */
  at: 'top' | 'bottom';
};

type Answer = { text: string; lang: string; note?: string };

/** What one can do with the sentences that are held: mark them, read them in another language, ask about a word. */
export function HeldSlip({ book, chapter, blocks, lang, held, marked, onMark, first: ask, at }: Props) {
  const own = useLang();
  const { read, trouble } = words[own];
  const [answer, setAnswer] = useState<Answer>();
  const asking = useWork();
  const [waiting, setWaiting] = useState('');
  const isOffline = useWaiting();

  const isOriginal = lang === book.lang;
  const { word } = held;
  const find = (wait: string, work: () => Promise<Answer>) => () =>
    ask(() => {
      setAnswer(undefined);
      setWaiting(wait);
      void asking.run(work, setAnswer);
    });
  const inOrder = [held.from, held.to].sort(compareSpots);
  const [first = held.from, last = held.to] = inOrder;

  const translateIt = async (): Promise<Answer> => {
    if (!book.lang) {
      const to = lang === 'hi' ? 'en' : 'hi';
      const other = await loadText(book, chapter, to);
      // The two are told differently, so a sentence has no twin, but a paragraph has.
      return { text: between(other?.blocks ?? [], [first[0], 0], [last[0], Infinity]), lang: to };
    }
    if (!isOriginal) return { text: between(blocks, first, last), lang: book.lang };
    const to = otherThan(book.lang, own);
    const sections = [...new Set(inOrder.map((spot) => sectionAt(book, chapter, spot)?.n ?? 0))];
    const translated = await Promise.all(sections.map((n) => translate(book, n, to)));
    return {
      text: between(translatedBlocks(blocks, translated), first, last),
      lang: to,
      note: read.translated,
    };
  };

  const explain = (asked: string) => async (): Promise<Answer> => {
    const [block, sentence] = held.from;
    const n = sectionAt(book, chapter, held.from)?.n ?? 0;
    const { meaning } = await withBook(book, chapter, () =>
      api.meaning(book.id, n, { block, sentence, word: asked, lang: own }),
    );
    return { text: meaning, lang: own };
  };

  return (
    <PaperSlip at={at} label={read.mark}>
      <div class="b-held">
        <Pair>
          <Button onClick={onMark}>{marked ? read.unmark : read.mark}</Button>
          <Button onClick={find(read.translating, translateIt)}>
            {isOriginal || !book.lang ? read.translate : read.original}
          </Button>
        </Pair>
        {word && isOriginal && (
          <Button onClick={find(read.looking, explain(word))}>{read.meaning(word)}</Button>
        )}
        <div role="status">
          {asking.busy && <p>{isOffline ? trouble.offline.join(' ') : waiting}</p>}
          {asking.why && <p>{trouble[asking.why].join(' ')}</p>}
          {answer && (
            <>
              <p class="answer" lang={answer.lang}>
                {answer.text}
              </p>
              {answer.note && <small>{answer.note}</small>}
            </>
          )}
        </div>
      </div>
    </PaperSlip>
  );
}

/** The words from one sentence to another, both of them in. */
function between(blocks: Block[], from: Spot, to: Spot): string {
  return blocks
    .slice(from[0], to[0] + 1)
    .map((block, i) =>
      sentencesOf(block)
        .filter(
          (_, s) => compareSpots([from[0] + i, s], from) >= 0 && compareSpots([from[0] + i, s], to) <= 0,
        )
        .join(''),
    )
    .join(' ')
    .trim();
}

import { useEffect, useState } from 'preact/hooks';
import type { BookSaid } from '../../shared/api.ts';
import { type Block, type Book, chapterOf, type Spot } from '../../shared/book.ts';
import { nameOf } from '../../shared/casts.ts';
import { type Language, typedIn } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { useVoice, voiceOf } from '../audio/turn.ts';
import { peopleBefore, withThe } from '../book/people-here.ts';
import { withBook } from '../book/sent.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import '../design/parts/ask-book.css';
import { PaperSlip } from '../design/parts/slip.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { useLang } from '../session.ts';
import { speak, unlock } from '../stage/stage.ts';
import { chapterName } from '../stories.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';
import { Numbers } from './meet.tsx';
import { type Mine, useSaying, wordsOf } from './saying.tsx';

type Props = {
  book: Book;
  /** The section they are in, and the first sentence that they haven't seen. */
  n: number;
  at: Spot;
  /** What is on the page, and its language. */
  blocks: Block[];
  page: string;
  /** To be answered in, until they speak another one. */
  lang: Language;
  /** Missing when there is nothing to tell yet. */
  onSoFar?: () => void;
  onRead: () => void;
};

/** So many people are offered to ask about. */
const PEOPLE = 2;

/** They ask, and the book answers from the pages they have read. */
export function AskBookSlip({ book, n, at, blocks, page, lang, onSoFar, onRead }: Props) {
  const own = useLang();
  const { read, answer } = words[own];
  const [asked, setAsked] = useState<string>();
  const [said, setSaid] = useState<BookSaid>();
  const [voice, setVoice] = useVoice();
  const [isOn, setOn] = useState(false);
  /** What to do again when it failed. */
  const [last, setLast] = useState<Mine>('');
  const work = useWork();

  const ask = (mine: Mine, shown?: string) => {
    setLast(mine);
    setAsked(shown);
    saying.setNote(undefined);
    void work.run(
      () =>
        withBook(book, chapterOf(n), async () => {
          const heard = await wordsOf(mine, (mp3) => api.hearQuestion(book.id, n, page, mp3));
          if (!heard) return;
          if (!shown) setAsked(heard.text);
          // From now on it needs no hearing, if the answer fails.
          setLast(heard.text);
          const to = shown ? own : (heard.lang ?? typedIn(heard.text, lang));
          const said = await api.askBook(book.id, n, { at, lang: to, page, asked: heard.text });
          return { said, voice: said.sound ? await voiceOf(said.sound) : undefined };
        }),
      (answered) => {
        if (!answered) return saying.setNote(answer.notHeard);
        setSaid(answered.said);
        setVoice(answered.voice);
        setOn(answered.voice !== undefined);
      },
    );
  };
  const saying = useSaying({
    label: read.ask,
    off: work.busy,
    turn: 0,
    onSaid: ask,
    onStart: () => setOn(false),
  });

  useEffect(() => {
    if (!voice || !isOn) return;
    let left = false;
    const speech = speak(undefined, voice.url, voice.loud);
    void speech.done.then(() => left || setOn(false));
    return () => {
      left = true;
      speech.stop();
    };
  }, [voice, isOn]);

  const anew = () => {
    setSaid(undefined);
    setAsked(undefined);
    setVoice(undefined);
    setOn(false);
  };

  const content = () => {
    if (work.why) return <TryAgain why={work.why} onAgain={() => ask(last, asked)} />;
    if (work.busy) return <p role="status">{read.lookingBack}</p>;
    if (said) {
      return (
        <>
          <p class="said" role="status" lang={said.says && said.lang}>
            {said.says ?? read.notYet}
          </p>
          {said.where && (
            <Where book={book} {...said.where} isReadable={[page, own].includes(said.where.lang)} />
          )}
          {said.isCare && <Numbers />}
          <Pair>
            {voice ? (
              <Button onClick={() => setOn(!isOn)}>{isOn ? read.pause : read.hearAgain}</Button>
            ) : (
              <Button onClick={onRead}>{read.goOn}</Button>
            )}
            <Button onClick={anew}>{read.askMore}</Button>
          </Pair>
        </>
      );
    }
    return (
      <>
        {!saying.isListening && <p>{saying.note ?? read.onlyRead}</p>}
        {!saying.isListening && !saying.field && (
          <People book={book} blocks={blocks} at={at} onSoFar={onSoFar} onAsk={ask} />
        )}
        {saying.field}
        {saying.below}
      </>
    );
  };

  return (
    <PaperSlip at="bottom" label={read.ask}>
      <div class="b-ask-book">
        <h2>{asked ? `“${asked}”` : read.ask}</h2>
        {content()}
      </div>
    </PaperSlip>
  );
}

type PeopleProps = Pick<Props, 'book' | 'blocks' | 'at' | 'onSoFar'> & {
  onAsk: (asked: string, shown: string) => void;
};

/** One tap is enough to ask for someone who spoke on the last pages, or for all that happened. */
function People({ book, blocks, at, onSoFar, onAsk }: PeopleProps) {
  const own = useLang();
  const { read } = words[own];
  const people = peopleBefore(book.id, blocks, at, PEOPLE);
  if (!people.length && !onSoFar) return null;
  return (
    <div class="people">
      {onSoFar && <Button onClick={onSoFar}>{read.soFar}</Button>}
      {people.map((who) => {
        const name = nameOf(book.id, who, own === 'hi') ?? who;
        const question = read.whoIs(own === 'en' ? withThe(name, blocks) : name);
        return (
          <Button
            key={who}
            onClick={() => {
              unlock();
              // The book may have the name in other letters.
              onAsk(name === who ? question : read.whoIs(`${name} (${who})`), question);
            }}
          >
            {question}
          </Button>
        );
      })}
    </div>
  );
}

type WhereProps = NonNullable<BookSaid['where']> & { book: Book; isReadable: boolean };

/** So that they can see for themselves. In a language that they don't read, only where it is. */
function Where({ book, chapter, line, lang, isReadable }: WhereProps) {
  const own = useLang();
  const name = chapterName(book, chapter, own);
  return (
    <figure>
      {isReadable && <blockquote lang={lang}>{line}</blockquote>}
      {name && <figcaption>{name}</figcaption>}
    </figure>
  );
}

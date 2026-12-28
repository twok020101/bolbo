import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type Block,
  type Book,
  chapterOf,
  compareSpots,
  isLast,
  type Section,
  type Spot,
  sectionAt,
  sectionsIn,
} from '../../shared/book.ts';
import { nameOf } from '../../shared/casts.ts';
import { isLanguage } from '../../shared/languages.ts';
import type { Both } from '../../shared/story.ts';
import type { MicProblem } from '../audio/recorder.ts';
import type { AloudState } from '../book/aloud.ts';
import { paint } from '../book/bands.ts';
import { type Hands, watchHands } from '../book/hands.ts';
import {
  COLOURS,
  type Colour,
  keep,
  keptIn,
  MARK_LETTERS,
  type Mark,
  stretchOf,
  useKept,
  withMark,
  withoutMarks,
} from '../book/kept.ts';
import type { Leaf } from '../book/leaves.ts';
import type { Letters } from '../book/letters.ts';
import { hasStoryBefore, isBack, unreadAt } from '../book/so-far.ts';
import {
  isSame,
  type Stretch,
  spotOf,
  textOf,
  touches,
  upTo,
  type Word,
  wholeSentences,
} from '../book/taken.ts';
import { languagesOf, type Translation } from '../book/translated.ts';
import { useReadConsent, useSendConsent } from '../design/parts/consent.tsx';
import { ContentsSlip } from '../design/parts/contents.tsx';
import { HintSlip, useHint } from '../design/parts/hint.tsx';
import { LettersSlip, TranslateSlip } from '../design/parts/letters.tsx';
import { AskButton, ListenButton, ReadButton } from '../design/parts/listen.tsx';
import { Foot, Pages, ReaderBar, type Slip } from '../design/parts/reader.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { loadBeside, minutesFor, textLang } from '../stories.ts';
import type { Why } from '../wait.ts';
import { type Words, words } from '../words.ts';
import { ArrivedSlip, OwnLangSlip, wayFrom } from './arrived.tsx';
import { AskBookSlip } from './ask-book.tsx';
import { ChapterText } from './chapter-text.tsx';
import { useListening } from './listen.ts';
import { useOffer } from './offer.ts';
import { useKeys, usePages } from './pages.ts';
import { type ReadingState, useReadingAloud } from './reading.ts';
import { BackSlip, SoFarSlip } from './so-far.tsx';
import { WordCard } from './word-card.tsx';

type Props = {
  book: Book;
  part: number;
  /** The telling that brought them here. */
  from?: string;
  /** What they want to read it in. The page may not be there yet. */
  lang: string;
  letters: Letters;
  credit?: Both;
  original: Block[];
  /** The same, or translated. */
  blocks: Block[];
  page: Translation;
};

/** A tap of a finger this near an edge turns the page. As a part of its width. */
const EDGE = 0.12;

/** Nobody turns to the next chapter before this. In milliseconds. */
const SETTLED = 600;

/** What they put a finger or the mouse on. */
type Taken = {
  stretch: Stretch;
  /** When it is only one. */
  word?: Word;
  /** They have let go. */
  isDone: boolean;
};

/** Where they are in the book. */
type Place = { n: number; at: Spot };

/** An open book: one chapter of it, a page at a time. */
export function OpenBook({ book, part, from, lang: wanted, letters, credit, original, blocks, page }: Props) {
  const own = useLang();
  const { lang } = page;
  /** For what is told beside the page: the language that the page has, or gets in a moment. */
  const told = page.state === 'busy' ? wanted : lang;
  const chapter = chapterOf(part);
  const { marks, folds } = useKept(book.id);
  const offer = useOffer(book, from);
  const consent = useSendConsent(book);
  const [slip, setSlip] = useState<Slip>();
  const [taken, setTaken] = useState<Taken>();
  /** Looked up before this page becomes their place in the book. */
  const [other] = useState(() => (from ? wayFrom(book, part) : undefined));
  const [way, setWay] = useState(other);
  // Not after another slip: then the second tap to turn the page would only close this one.
  const hint = useHint(other === undefined);
  /** The story so far: offered when they come back on another day, or being told. */
  const [recap, setRecap] = useState<'offered' | Place | undefined>(() =>
    !from && isBack(book, part) ? 'offered' : undefined,
  );
  /** The page could be in their language, and they haven't said yet which one they want. */
  const [isForeign, setForeign] = useState(
    () => recap === undefined && lang === book.lang && lang !== own && !keptIn(book.id).lang,
  );
  /** They ask the book something. */
  const [question, setQuestion] = useState<Place>();
  /** A new bookmark drops in. One that is there already just hangs. */
  const [isDropping, setDropping] = useState(false);

  /** Only the page is left. */
  const clear = () => {
    setSlip(undefined);
    setTaken(undefined);
    setWay(undefined);
    setRecap(undefined);
    setQuestion(undefined);
    setDropping(false);
    hint.done();
    // They read on as it is, and are not asked again in this book.
    if (isForeign) keep(book.id, { lang });
    setForeign(false);
  };
  const readIn = (next: string) => {
    const change = () => {
      clear();
      keep(book.id, { lang: next });
    };
    if (next === book.lang) change();
    else consent.first(change);
  };
  /** Nothing that they asked for lies over the page. */
  const isBare = !way && !slip && !taken && !question && typeof recap !== 'object';
  const toOwnLang = isForeign ? () => readIn(own) : undefined;
  const foldsIn = folds.filter((fold) => fold.chapter === chapter);
  const pages = usePages(
    {
      book,
      part,
      blocks,
      lang,
      size: letters.size,
      bookmarks: foldsIn.map((fold) => fold.at),
      visit: other?.isOwn ? from : undefined,
    },
    clear,
  );
  const { leaf, turn, open } = pages;
  const voice = useListening({ book, chapter, lang, blocks }, pages, taken !== undefined);
  const isListening = voice.state === 'on' || voice.state === 'busy';
  const mine = useReadingAloud({ book, chapter, lang, blocks }, pages, taken !== undefined);
  const readConsent = useReadConsent();
  /** Only one of the two voices at a time. */
  const hush = () => {
    voice.pause();
    mine.stop();
  };
  const listen = () => {
    mine.stop();
    consent.first(voice.start);
  };
  const readAloud = () => {
    clear();
    voice.stop();
    consent.first(() => readConsent.first(() => void mine.start()));
  };

  const section = leaf && sectionAt(book, chapter, leaf.spot);
  const place = leaf && section && { n: section.n, at: leaf.spot };
  const lookBack =
    place && hasStoryBefore(book, place.n, place.at)
      ? () =>
          consent.first(() => {
            unlock(); // it is told a few seconds after this tap
            hush();
            clear();
            setRecap({ n: place.n, at: unreadAt(place.at) });
          })
      : undefined;

  const askBook = () => {
    if (!place || !leaf) return;
    consent.first(() => {
      hush();
      clear();
      if (!question) setQuestion({ n: place.n, at: leaf.next });
    });
  };

  const tell = (n: number) =>
    consent.first(() => {
      unlock(); // when both recordings end by themselves, no later tap would do it
      go({ at: 'tell', story: book.id, part: n });
    });

  const meet = (n: number) =>
    consent.first(() => {
      unlock(); // they speak first, and this is the last tap before that
      go({ at: 'meet', story: book.id, part: n });
    });

  // What we retold has other sentences in each language, so a highlight belongs to one of them.
  const here = useMemo(
    () => marks.filter((mark) => mark.chapter === chapter && (book.lang || mark.lang === lang)),
    [marks, lang],
  );
  const markAt = (what: Stretch) => here.find((mark) => touches(stretchOf(mark, lang), what));
  const touched = taken ? here.filter((mark) => touches(stretchOf(mark, lang), taken.stretch)) : [];
  const [mark] = touched;
  usePaint(pages, here, lang, taken?.stretch);

  const markOf = ({ from, to }: Stretch): Mark => ({
    chapter,
    at: spotOf(from),
    letter: from[2],
    to,
    lang,
    t: textOf(blocks, { from, to }).slice(0, MARK_LETTERS),
  });
  const highlight = (colour?: Colour) => {
    if (!taken) return;
    const rest = withoutMarks(keptIn(book.id).marks, touched);
    keep(book.id, { marks: colour ? withMark(rest, { ...markOf(taken.stretch), colour }) : rest });
    clear();
  };

  const foldsHere = foldsIn.filter((fold) => pages.isHere(fold.at));
  const onBookmark = () => {
    if (!leaf) return;
    const { folds } = keptIn(book.id);
    setDropping(foldsHere.length === 0);
    const first = markOf(wholeSentence(leaf.spot));
    keep(book.id, { folds: foldsHere.length ? withoutMarks(folds, foldsHere) : withMark(folds, first) });
  };

  useHands(pages.scroller, pages.leafWidth, {
    onTake(first, last, isDone) {
      hush();
      setSlip(undefined);
      setWay(undefined);
      setRecap(undefined);
      setQuestion(undefined);
      setTaken({ stretch: upTo(first, last), word: isSame(first, last) ? first : undefined, isDone });
    },
    onTap({ target, across, isMouse, word }) {
      if (slip || taken || recap || question) return clear();
      // What was only offered goes, and the tap still does what it does on a page.
      if (way || isForeign || hint.isOn) clear();
      if (target.closest('.b-end button, a')) return;
      const by = across < EDGE ? -1 : across > 1 - EDGE ? 1 : undefined;
      const marked = word && markAt(word);
      if (word && (isMouse || marked || !by || !pages.leadsOn(by) || target.closest('.b-word'))) {
        hush();
        setTaken({ stretch: marked ? stretchOf(marked, lang) : word, word, isDone: true });
      } else if (by) turn(by);
    },
    onTurn: turn,
    drag: pages.drag,
  });
  /** Everything a finger can do with a sentence, for someone who has only keys. */
  const takeBeside = (by: 1 | -1) => {
    const spots = pages.spots();
    const at = taken ? spots.findIndex((spot) => compareSpots(spot, spotOf(taken.stretch.from)) === 0) : -1;
    const spot = spots[at < 0 && by < 0 ? spots.length - 1 : at + by];
    clear();
    if (spot) setTaken({ stretch: wholeSentence(spot), isDone: true });
  };
  const toggle = (which: Slip) => {
    clear();
    if (slip !== which) setSlip(which);
  };
  const [on, back] = [(isHeld: boolean) => turn(1, isHeld), (isHeld: boolean) => turn(-1, isHeld)];
  useKeys({
    ArrowDown: () => takeBeside(1),
    ArrowUp: () => takeBeside(-1),
    b: onBookmark,
    l: () => (isListening ? voice.pause() : listen()),
    r: () => (mine.isOn ? mine.stop() : readAloud()),
    c: () => toggle('contents'),
    t: () => toggle('translate'),
    a: askBook,
    ArrowRight: on,
    PageDown: on,
    ' ': question ? undefined : on, // there it is for the microphone
    ArrowLeft: back,
    PageUp: back,
    'Shift+ ': back,
    Escape: clear,
  });

  useEffect(() => {
    const timer = setTimeout(() => loadBeside(book, chapter, textLang(wanted, own)), SETTLED);
    return () => clearTimeout(timer);
  }, []);

  // Built once: turning a page changes nothing in it.
  const text = useMemo(
    () => (
      <ChapterText
        book={book}
        chapter={chapter}
        blocks={blocks}
        credit={credit}
        translated={book.lang !== undefined && lang !== book.lang}
        offer={offer}
        onTell={tell}
        onMeet={meet}
        onOpen={open}
        onTurn={turn}
      />
    ),
    [blocks, offer?.id, own],
  );

  const stop = leaf && stopAfter(book, chapter, leaf.spot);
  const notNow = page.state ?? whyNot(voice.state) ?? whyNotRead(mine.state);
  return (
    <section class="b-screen b-full b-reader">
      <ReaderBar
        open={slip}
        onOpen={toggle}
        marked={leaf?.page ? foldsHere.length > 0 : undefined}
        onBookmark={onBookmark}
      />
      <Pages
        {...pages}
        lang={lang}
        size={letters.size}
        retold={!book.lang}
        ribbon={foldsHere.length > 0 && { isDropping, onDropped: () => setDropping(false) }}
        onTurn={turn}
        slip={
          <>
            {slip === 'contents' && (
              <ContentsSlip
                book={book}
                chapter={chapter}
                marks={marks}
                folds={folds}
                onTell={tell}
                onSoFar={lookBack}
                onGo={(to, at) => {
                  clear();
                  open(to, at);
                }}
              />
            )}
            {slip === 'letters' && <LettersSlip {...letters} />}
            {slip === 'translate' && (
              <TranslateSlip lang={wanted} langs={languagesOf(book)} onLang={readIn} />
            )}
            {way && (
              <ArrivedSlip
                book={book}
                part={part}
                way={way}
                onGo={() => {
                  clear();
                  open(chapterOf(way.n), way.at);
                }}
                onOwnLang={toOwnLang}
              />
            )}
            {recap === 'offered' && lookBack && !hint.isOn && <BackSlip onTell={lookBack} onRead={clear} />}
            {typeof recap === 'object' && (
              <SoFarSlip book={book} {...recap} lang={isLanguage(told) ? told : own} onRead={clear} />
            )}
            {question && (
              <AskBookSlip
                book={book}
                {...question}
                blocks={blocks}
                page={lang}
                lang={isLanguage(told) ? told : own}
                onSoFar={lookBack}
                onRead={clear}
              />
            )}
            {isBare && hint.isOn && <HintSlip onDone={clear} onOwnLang={toOwnLang} />}
            {isBare && !hint.isOn && toOwnLang && <OwnLangSlip onOwnLang={toOwnLang} onAsItIs={clear} />}
            {taken?.isDone && (
              <WordCard
                book={book}
                chapter={chapter}
                original={original}
                blocks={blocks}
                lang={lang}
                taken={taken.stretch}
                word={taken.word}
                colour={mark && (mark.colour ?? COLOURS[0])}
                isMarked={mark !== undefined}
                onHighlight={highlight}
                onRemove={() => highlight()}
                onTake={(stretch) => setTaken({ stretch, isDone: true })}
                onListen={
                  voice.canListen &&
                  (() =>
                    consent.first(() => {
                      clear();
                      mine.stop();
                      voice.from(taken.stretch.from);
                    }))
                }
                first={consent.first}
                onLost={() => setTaken(undefined)}
                paper={pages.paper}
                sheet={pages.sheet}
                laid={pages.laid}
              />
            )}
          </>
        }
      >
        {text}
      </Pages>
      <Foot
        left={
          mine.isOn
            ? hintFor(words[own], mine.isUnderWay)
            : footLine(words[own], notNow, micProblem(mine.state), leaf, stop, book)
        }
        again={
          canAskAgain(page.state)
            ? page.again
            : canAskAgain(whyNot(voice.state))
              ? voice.start
              : canAskAgain(whyNotRead(mine.state))
                ? readAloud
                : undefined
        }
        page={leaf?.page ?? 0}
        beside={leaf?.beside}
        of={leaf?.of ?? 0}
      >
        {voice.canListen && leaf !== undefined && leaf.page > 0 && (
          <ListenButton
            isOn={isListening}
            isBusy={voice.state === 'busy'}
            pace={voice.state && !whyNot(voice.state) ? voice.pace : undefined}
            who={nameOf(book.id, voice.who, own === 'hi')}
            onStart={listen}
            onPause={voice.pause}
            onPace={voice.nextPace}
          />
        )}
        {voice.canListen && leaf !== undefined && leaf.page > 0 && (
          <ReadButton
            isOn={mine.isOn}
            isBusy={mine.state === 'opening'}
            level={mine.level}
            onStart={readAloud}
            onStop={mine.stop}
          />
        )}
        {place && <AskButton isOpen={question !== undefined} onClick={askBook} />}
      </Foot>
      {consent.sheet}
      {readConsent.sheet}
    </section>
  );
}

const wholeSentence = ([block, sentence]: Spot): Stretch =>
  wholeSentences({ from: [block, sentence, 0], to: [block, sentence, 0] });

/** Listens once, and always does what the newest screen says. */
function useHands(scroller: RefObject<HTMLElement | null>, leafWidth: () => number, hands: Hands): void {
  const latest = useRef(hands);
  latest.current = hands;
  useEffect(() => {
    if (!scroller.current) return;
    return watchHands(scroller.current, leafWidth, {
      onTake: (...taken) => latest.current.onTake(...taken),
      onTap: (tap) => latest.current.onTap(tap),
      onTurn: (by) => latest.current.onTurn(by),
      drag: {
        start: (...how) => latest.current.drag.start(...how),
        move: (part) => latest.current.drag.move(part),
        end: (...how) => latest.current.drag.end(...how),
      },
    });
  }, []);
}

/** Paints the highlights and what is taken, again whenever the words have moved. */
function usePaint(
  { sheet, behind, laid }: Pick<ReturnType<typeof usePages>, 'sheet' | 'behind' | 'laid'>,
  marks: Mark[],
  lang: string,
  taken: Stretch | undefined,
): void {
  useLayoutEffect(() => {
    if (!sheet.current || !behind.current) return;
    paint(behind.current, sheet.current, [
      ...marks.map((mark) => ({ ...stretchOf(mark, lang), colour: mark.colour ?? COLOURS[0] })),
      ...(taken ? [{ ...taken, colour: 'taken' as const }] : []),
    ]);
  }, [marks, lang, taken, laid]);
}

/** The section whose end comes next: one that can be told, or the last of the chapter. */
function stopAfter(book: Book, chapter: number, spot: Spot): Section | undefined {
  const sections = sectionsIn(book, chapter);
  const at = sections.findIndex((section) => section === sectionAt(book, chapter, spot));
  return sections.slice(at).find((section) => section.tellable) ?? sections.at(-1);
}

/** Not while it is on its way, nor when today's money for it is used up. */
const canAskAgain = (state: Translation['state']) => state && state !== 'busy' && state !== 'full';

/** Why the voice doesn't read, when something went wrong. */
const whyNot = (state: AloudState): Why | undefined =>
  state === 'on' || state === 'busy' || state === 'paused' ? undefined : state;

/** Why nobody can hear them. */
const micProblem = (state: ReadingState): MicProblem | undefined =>
  state !== undefined && Object.hasOwn(words.en.tell.noMic, state) ? (state as MicProblem) : undefined;

/** Why Saaras can't follow them. */
const whyNotRead = (state: ReadingState): Why | undefined =>
  state === 'on' || state === 'opening' || micProblem(state) ? undefined : (state as Why | undefined);

/** Until they have said the first word. */
const hintFor = ({ read }: Words, isUnderWay: boolean): string => (isUnderWay ? '' : read.fromLit);

function footLine(
  { read, tell, trouble }: Words,
  state: Translation['state'],
  mic: MicProblem | undefined,
  leaf: Leaf | undefined,
  stop: Section | undefined,
  book: Book,
): string {
  if (mic) return tell.noMic[mic];
  if (state) return state === 'busy' ? read.translating : trouble[state][0];
  if (!leaf || !stop) return '';
  if (leaf.page === 0)
    return stop.tellable ? read.yourTurn : isLast(book, stop.n) ? read.bookEnd : read.chapterEnd;
  const minutes = minutesFor(leaf.wordsLeft);
  return stop.tellable ? read.turnIn(minutes) : read.chapterEndsIn(minutes);
}

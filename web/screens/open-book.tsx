import type { RefObject } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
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
  sentencesOf,
} from '../../shared/book.ts';
import type { Both } from '../../shared/story.ts';
import { type Held, watchHands } from '../book/hold.ts';
import { keep, keptIn, MARK_LETTERS, type Mark, useKept, withMarks, withoutMarks } from '../book/kept.ts';
import type { Leaf } from '../book/leaves.ts';
import type { Letters } from '../book/letters.ts';
import { languagesOf, type Translation } from '../book/translated.ts';
import { useSendConsent } from '../design/parts/consent.tsx';
import { ContentsSlip } from '../design/parts/contents.tsx';
import { LettersSlip } from '../design/parts/letters.tsx';
import { Foot, Pages, ReaderBar, type Slip } from '../design/parts/reader.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { minutesFor } from '../stories.ts';
import { type Words, words } from '../words.ts';
import { ArrivedSlip, wayFrom } from './arrived.tsx';
import { ChapterText } from './chapter-text.tsx';
import { HeldSlip } from './held.tsx';
import { useOffer } from './offer.ts';
import { useKeys, usePages, usePaint } from './pages.ts';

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

/** A tap this near an edge turns the page. As a part of its width. */
const EDGE = 0.25;

/** An open book: one chapter of it, a page at a time. */
export function OpenBook({ book, part, from, lang: wanted, letters, credit, original, blocks, page }: Props) {
  const own = useLang();
  const { lang } = page;
  const chapter = chapterOf(part);
  const { marks, folds } = useKept(book.id);
  const offer = useOffer(book, from);
  const consent = useSendConsent(book);
  const [slip, setSlip] = useState<Slip>();
  const [held, setHeld] = useState<Held>();
  /** The finger is up, and what it held stays taken. */
  const [taken, setTaken] = useState(false);
  /** Looked up before this page becomes their place in the book. */
  const [other] = useState(() => (from ? wayFrom(book, part) : undefined));
  const [way, setWay] = useState(other);

  /** Only the page is left. */
  const clear = () => {
    setSlip(undefined);
    setHeld(undefined);
    setTaken(false);
    setWay(undefined);
  };
  const pages = usePages(
    { book, part, blocks, lang, size: letters.size, visit: other?.isOwn ? from : undefined },
    clear,
  );
  const { leaf, turn, open } = pages;

  const tell = (n: number) =>
    consent.first(() => {
      unlock(); // when both recordings end by themselves, no later tap would do it
      go({ at: 'tell', story: book.id, part: n });
    });

  const markOf = (at: Spot): Mark => ({ chapter, at, lang, t: beginningOf(blocks, at) });
  // What we retold has other sentences in each language, so a mark belongs to one of them.
  const here = useMemo(
    () => marks.filter((mark) => mark.chapter === chapter && (book.lang || mark.lang === lang)),
    [marks, lang],
  );
  const heldMarks = held ? spotsBetween(blocks, held).map(markOf) : [];
  const isMark = (at: Spot) => here.some((mark) => compareSpots(mark.at, at) === 0);
  const isMarked = heldMarks.every(({ at }) => isMark(at));
  usePaint(pages.sheet, here, held, blocks);

  const foldsHere = folds.filter((fold) => fold.chapter === chapter && pages.isHere(fold.at));
  const onFold = () => {
    if (!leaf) return;
    const { folds } = keptIn(book.id);
    keep(book.id, {
      folds: foldsHere.length ? withoutMarks(folds, foldsHere) : withMarks(folds, [markOf(leaf.spot)]),
    });
  };

  useHands(pages.scroller, {
    onHold(now) {
      clear();
      setHeld(now);
    },
    onHeld: () => setTaken(true),
    onTap(target, across, at) {
      if (slip || held || way) return clear();
      // The word's own slip closes by itself.
      if (target.closest('button, a') || pages.sheet.current?.querySelector('.b-slip')) return;
      if (at && isMark(at)) {
        setHeld({ from: at, to: at });
        setTaken(true);
      } else if (across > 1 - EDGE) turn(1);
      else if (across < EDGE) turn(-1);
    },
    onPast: turn,
  });
  const [on, back] = [() => turn(1), () => turn(-1)];
  useKeys({ ArrowRight: on, PageDown: on, ' ': on, ArrowLeft: back, PageUp: back, Escape: clear });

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
        onOpen={open}
        onTurn={turn}
      />
    ),
    [blocks, offer?.id, own],
  );

  return (
    <section class="b-screen b-reader">
      <ReaderBar
        open={slip}
        onOpen={(which) => {
          clear();
          if (slip !== which) setSlip(which);
        }}
        folded={leaf?.page ? foldsHere.length > 0 : undefined}
        onFold={onFold}
      />
      <Pages
        {...pages}
        lang={lang}
        size={letters.size}
        retold={!book.lang}
        folded={foldsHere.length > 0}
        slip={
          <>
            {slip === 'contents' && (
              <ContentsSlip
                book={book}
                chapter={chapter}
                marks={marks}
                folds={folds}
                onTell={tell}
                onGo={(to, at) => {
                  clear();
                  open(to, at);
                }}
              />
            )}
            {slip === 'letters' && (
              <LettersSlip
                {...letters}
                lang={wanted}
                langs={languagesOf(book)}
                onLang={(next) => {
                  const change = () => keep(book.id, { lang: next });
                  if (next === book.lang) change();
                  else consent.first(change);
                }}
              />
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
              />
            )}
            {held && taken && (
              <HeldSlip
                book={book}
                chapter={chapter}
                blocks={original}
                lang={lang}
                held={held}
                marked={isMarked}
                at={isLow(pages.sheet) ? 'top' : 'bottom'}
                first={consent.first}
                onMark={() => {
                  const { marks } = keptIn(book.id);
                  keep(book.id, {
                    marks: isMarked ? withoutMarks(marks, heldMarks) : withMarks(marks, heldMarks),
                  });
                  clear();
                }}
              />
            )}
          </>
        }
      >
        {text}
      </Pages>
      <Foot
        left={footLine(words[own], page, leaf, leaf && stopAfter(book, chapter, leaf.spot), book)}
        again={canAskAgain(page) ? page.again : undefined}
        page={leaf?.page ?? 0}
        of={leaf?.of ?? 0}
        onTurn={turn}
      />
      {consent.sheet}
    </section>
  );
}

/** Listens once, and always does what the newest screen says. */
function useHands(scroller: RefObject<HTMLElement | null>, hands: Parameters<typeof watchHands>[1]): void {
  const latest = useRef(hands);
  latest.current = hands;
  useEffect(() => {
    if (!scroller.current) return;
    return watchHands(scroller.current, {
      onHold: (held) => latest.current.onHold(held),
      onHeld: () => latest.current.onHeld(),
      onTap: (...tap) => latest.current.onTap(...tap),
      onPast: (by) => latest.current.onPast(by),
    });
  }, []);
}

/** The sentences from one to another, in the order they are read. */
function spotsBetween(blocks: Block[], { from, to }: Held): Spot[] {
  const [first = from, last = to] = [from, to].sort(compareSpots);
  return blocks
    .slice(first[0], last[0] + 1)
    .flatMap(({ s = [0] }, i) =>
      s
        .map((_, sentence): Spot => [first[0] + i, sentence])
        .filter((spot) => compareSpots(spot, first) >= 0 && compareSpots(spot, last) <= 0),
    );
}

function beginningOf(blocks: Block[], [block, sentence]: Spot): string {
  const at = blocks[block];
  return (at && sentencesOf(at)[sentence]?.trim().slice(0, MARK_LETTERS)) ?? '';
}

/** What is held is in the lower half of the page, where a slip from below would hide it. */
function isLow(sheet: RefObject<HTMLElement | null>): boolean {
  const box = sheet.current?.querySelector('[data-held]')?.getClientRects()[0];
  return (box?.top ?? 0) > innerHeight / 2;
}

/** The section whose end comes next: one that can be told, or the last of the chapter. */
function stopAfter(book: Book, chapter: number, spot: Spot): Section | undefined {
  const sections = sectionsIn(book, chapter);
  const at = sections.findIndex((section) => section === sectionAt(book, chapter, spot));
  return sections.slice(at).find((section) => section.tellable) ?? sections.at(-1);
}

/** Not while it is on its way, nor when today's money for it is used up. */
const canAskAgain = ({ state }: Translation) => state && state !== 'busy' && state !== 'full';

function footLine(
  { read, trouble }: Words,
  { state }: Translation,
  leaf: Leaf | undefined,
  stop: Section | undefined,
  book: Book,
): string {
  if (state) return state === 'busy' ? read.translating : trouble[state][0];
  if (!leaf || !stop) return '';
  if (leaf.page === 0)
    return stop.tellable ? read.yourTurn : isLast(book, stop.n) ? read.bookEnd : read.chapterEnd;
  const minutes = minutesFor(leaf.wordsLeft);
  return stop.tellable ? read.turnIn(minutes) : read.chapterEndsIn(minutes);
}

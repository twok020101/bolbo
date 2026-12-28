import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Block, Book, Point } from '../../shared/book.ts';
import { isLanguage } from '../../shared/languages.ts';
import { type Aloud, type AloudState, newAloud, type Said } from '../book/aloud.ts';
import { type Box, boxesOf, paintSpoken } from '../book/bands.ts';
import { after } from '../book/leaves.ts';
import { unlock } from '../stage/player.ts';
import type { usePages } from './pages.ts';

/** A voice reads the page that is open. The word it says lights up, and the pages turn with it. */

/** How fast it can be. A tap takes the next one. */
const PACES = [1, 1.25, 1.5, 0.8];

type Reading = { book: Book; chapter: number; lang: string; blocks: Block[] };

/** `isHidden` while they look at something else on the page. */
export function useListening(reading: Reading, pages: ReturnType<typeof usePages>, isHidden: boolean) {
  const { book, chapter, lang } = reading;
  const [state, setState] = useState<AloudState>();
  const [pace, setPace] = useState(1);
  const [who, setWho] = useState<string>();
  const latest = useRef({ reading, pages });
  latest.current = { reading, pages };
  const aloud = useRef<Aloud>(undefined);
  /** What it says now, and where that sentence stands. */
  const now = useRef<{ said: Said; sentence: Box[] }>(undefined);

  const show = (said: Said, isMoved = false) => {
    const { sheet, spoken, follow } = latest.current.pages;
    if (!sheet.current || !spoken.current) return;
    const before = now.current;
    const isSame = !isMoved && String(before?.said.sentence.from) === String(said.sentence.from);
    const sentence = isSame && before ? before.sentence : boxesOf(sheet.current, said.sentence);
    const word = boxesOf(sheet.current, said.word);
    now.current = { said, sentence };
    setWho(said.who);
    paintSpoken(spoken.current, sentence, word);
    if (word[0]) follow(word[0].left, !before);
  };
  const clear = () => {
    now.current = undefined;
    setWho(undefined);
    latest.current.pages.spoken.current?.replaceChildren();
  };

  // The words have moved, and the voice goes on.
  useLayoutEffect(() => {
    if (now.current) show(now.current.said, true);
  }, [pages.laid]);

  useLayoutEffect(() => {
    if (pages.spoken.current) pages.spoken.current.hidden = isHidden;
  }, [isHidden]);

  // Another language has another voice.
  useEffect(
    () => () => {
      aloud.current?.stop();
      aloud.current = undefined;
    },
    [book, chapter, lang],
  );

  const from = (point: Point) => {
    if (!isLanguage(lang)) return;
    unlock();
    clear();
    aloud.current ??= newAloud(book, chapter, lang, () => latest.current.reading.blocks, {
      state(next) {
        setState(next);
        if (!next) clear();
      },
      word: show,
      end: (last) => latest.current.pages.follow(after(last)),
    });
    aloud.current.setPace(pace);
    aloud.current.from(point);
  };

  return {
    state,
    pace,
    /** Who talks, as in `Block`. Nobody for the narrator. */
    who,
    /** Bolbo has no voice for every language that a book can be in. */
    canListen: isLanguage(lang),
    from,
    pause: () => aloud.current?.pause(),
    /** Nobody listens any more, and the <audio> is free. */
    stop() {
      aloud.current?.stop();
      aloud.current = undefined;
    },
    /** Reads on, or from the top of this page when they have turned to another one. */
    start() {
      if (state && pages.isHeard()) return aloud.current?.goOn();
      const [first] = pages.spots();
      if (first) from([...first, 0]);
    },
    nextPace() {
      const next = PACES[(PACES.indexOf(pace) + 1) % PACES.length] ?? 1;
      setPace(next);
      aloud.current?.setPace(next);
    },
  };
}

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { HeardSoFar } from '../../shared/api.ts';
import { type Block, type Book, comparePoints, sectionAt } from '../../shared/book.ts';
import { isLanguage } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { type Line, openLine } from '../audio/line.ts';
import { MicError, type MicProblem } from '../audio/recorder.ts';
import { boxesOf, paintSpoken } from '../book/bands.ts';
import { type Follower, newFollower } from '../book/follow.ts';
import { after } from '../book/leaves.ts';
import { type PageWord, wordsFrom } from '../book/page-words.ts';
import { withBook } from '../book/sent.ts';
import { spotOf } from '../book/taken.ts';
import { sharedAudio, unlock } from '../stage/player.ts';
import { type Why, whyOf } from '../wait.ts';
import type { usePages } from './pages.ts';

/**
 * They read the page aloud. The word that comes next is lit, and moves on as they say it. When they stop at a word for a
 * while, the narrator says it once. Nobody tells them that something was wrong.
 */

/** In milliseconds. They haven't come further for so long, and said nothing for so long. */
const [STUCK, SILENT] = [5000, 2000];
/** Then nobody reads any more. */
const GONE = 40_000;
/** The end of the narrator's word can still be heard in the room. */
const ECHO = 300;
const LOOK_EVERY = 250;

type Reading = { book: Book; chapter: number; lang: string; blocks: Block[] };
export type ReadingState = 'opening' | 'on' | Why | MicProblem | undefined;

/** What one reading needs until it ends. */
type Run = {
  words: PageWord[];
  follower: Follower;
  /** The number of the word that comes next. */
  next: number;
  line?: Line;
  /** When they came to this word, and when something was heard. */
  since: number;
  heardAt: number;
  /** The word that the narrator has said. */
  helped: number;
};

export function useReadingAloud(reading: Reading, pages: ReturnType<typeof usePages>, isHidden: boolean) {
  const { book, chapter, lang } = reading;
  const [state, setState] = useState<ReadingState>();
  /** They have said the first word. */
  const [isUnderWay, setUnderWay] = useState(false);
  const latest = useRef({ reading, pages });
  latest.current = { reading, pages };
  const run = useRef<Run>(undefined);
  /** Where they stopped, to go on from there. */
  const left = useRef<PageWord>(undefined);

  const paint = (isStart = false) => {
    const { sheet, spoken, follow } = latest.current.pages;
    const { words = [], next = 0 } = run.current ?? {};
    const word = words[next];
    if (!sheet.current || !spoken.current || !word) return;
    const boxes = boxesOf(sheet.current, word);
    const [block, sentence] = word.from;
    paintSpoken(spoken.current, boxesOf(sheet.current, { from: [block, sentence, 0], to: word.from }), boxes);
    if (boxes[0]) follow(boxes[0].left, isStart);
  };

  const stop = (why?: ReadingState) => {
    const { line, words, next = 0 } = run.current ?? {};
    run.current = undefined;
    left.current = words?.[next];
    line?.close();
    latest.current.pages.spoken.current?.replaceChildren();
    setState(why);
  };

  /** Begins there, or goes there. */
  const goTo = (word: PageWord | undefined) => {
    const { reading, pages } = latest.current;
    const [first] = pages.spots();
    const spot = word ? spotOf(word.from) : first;
    if (!spot) return false;
    const words = wordsFrom(book, chapter, reading.blocks, spot);
    const next = word ? words.findIndex(({ from }) => comparePoints(from, word.from) >= 0) : 0;
    if (next < 0 || !words.length) return false;
    const now = performance.now();
    const follower = newFollower(
      words.map(({ text }) => text),
      next,
    );
    run.current = { ...run.current, words, follower, next, since: now, heardAt: now, helped: -1 };
    paint(true);
    return true;
  };

  const hear = ({ text, isLast }: HeardSoFar) => {
    const now = run.current;
    if (!now) return;
    if (!text && !isLast) {
      now.since = now.heardAt = performance.now();
      return setState('on');
    }
    now.heardAt = performance.now();
    const next = now.follower.hear(text);
    if (isLast) now.follower.rest();
    const toCome = now.words.length - next;
    // The last word is easily swallowed.
    if (toCome === 0 || (toCome === 1 && isLast)) {
      const last = now.words.at(-1);
      stop();
      left.current = undefined;
      if (last) latest.current.pages.follow(after(spotOf(last.from)));
      return;
    }
    if (next === now.next) return;
    now.next = next;
    now.since = now.heardAt;
    setUnderWay(true);
    paint();
  };

  /** The narrator says the word at which they have stopped. */
  const help = async (now: Run) => {
    const word = now.words[now.next];
    now.helped = now.next;
    const spot = word && spotOf(word.from);
    const n = spot && sectionAt(book, chapter, spot)?.n;
    if (!spot || n === undefined || !isLanguage(lang)) return;
    const [block, sentence, letter] = word.from;
    let url = '';
    try {
      const mp3 = await withBook(book, chapter, () =>
        api.aloud(book.id, n, { block, sentence, letter, lang, isWord: true }),
      );
      // They may have found it themselves.
      if (run.current !== now || now.words[now.next] !== word) return;
      url = URL.createObjectURL(mp3);
      const audio = sharedAudio();
      now.line?.setDeaf(true);
      audio.src = url;
      await audio.play();
      await new Promise((resolve) => {
        audio.addEventListener('ended', resolve, { once: true });
        audio.addEventListener('pause', resolve, { once: true });
      });
      await new Promise((resolve) => setTimeout(resolve, ECHO));
    } catch {
      // Then it stays quiet: the word is still there to be read.
    } finally {
      URL.revokeObjectURL(url);
      now.line?.setDeaf(false);
      now.heardAt = performance.now();
    }
  };

  const nextWord = () => run.current?.words[run.current.next];
  /** False when they have left while the phone was asking for the microphone. */
  const keepLine = (line: Line): boolean => {
    if (run.current) run.current.line = line;
    return run.current !== undefined;
  };

  useEffect(() => {
    if (state !== 'on') return;
    const timer = setInterval(() => {
      const now = run.current;
      if (!now) return;
      const time = performance.now();
      if (time - Math.max(now.since, now.heardAt) > GONE) return stop();
      const isStuck = time - now.since > STUCK && time - now.heardAt > SILENT;
      if (isStuck && isUnderWay && now.helped !== now.next) void help(now);
    }, LOOK_EVERY);
    return () => clearInterval(timer);
  }, [state, isUnderWay]);

  // The words have moved.
  useLayoutEffect(() => {
    if (run.current) paint();
  }, [pages.laid]);
  useLayoutEffect(() => {
    if (pages.spoken.current && run.current) pages.spoken.current.hidden = isHidden;
  }, [isHidden]);
  // They have turned to another page, and read there.
  useEffect(() => {
    if (run.current && !pages.isHeard() && !goTo(undefined)) stop();
  }, [pages.leaf?.spot]);
  useEffect(() => () => stop(), [book, chapter, lang]);

  return {
    state,
    isOn: state === 'on' || state === 'opening',
    isUnderWay,
    level: () => run.current?.line?.level() ?? 0,
    stop: () => run.current && stop(),
    /** Call inside a tap. From where they stopped, if they can see it, or from the top of the page. */
    async start() {
      if (!isLanguage(lang) || run.current) return;
      unlock();
      const { pages } = latest.current;
      const before = left.current;
      if (!goTo(before && pages.isHere(spotOf(before.from)) ? before : undefined)) return;
      const word = nextWord();
      const n = word && sectionAt(book, chapter, spotOf(word.from))?.n;
      if (n === undefined) return;
      setUnderWay(false);
      setState('opening');
      try {
        const line = await openLine((use) => withBook(book, chapter, () => use(api.line(book.id, n, lang))), {
          heard: hear,
          ended: (error) =>
            stop(error === undefined ? undefined : error instanceof MicError ? error.why : whyOf(error)),
        });
        if (!keepLine(line)) line.close();
      } catch (error) {
        stop(error instanceof MicError ? error.why : whyOf(error));
      }
    },
  };
}
